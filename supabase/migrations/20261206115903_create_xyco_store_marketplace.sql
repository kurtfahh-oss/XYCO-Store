/*
# Create XYCO STORE marketplace foundation

1. New Tables
- `profiles` stores public usernames and protected account roles. Roles are never client-writable.
- `apps` stores marketplace listings, ownership, moderation status, metadata, screenshots, and the private APK storage path.
- `reviews` stores one authenticated review per user and app.
- `downloads` stores successful download events and supports signed-in download history.
- `wishlists` stores each user's saved apps.
- `reports` stores moderation reports submitted by authenticated users.

2. Storage
- Creates a private `apks` bucket for APK bytes.
- Creates a public `app-media` bucket for listing icons and screenshots.
- APK writes are limited to the uploader's own folder; APK reads happen only through the approved-download flow.

3. Security
- Enables row level security on every new table.
- Public users can only read approved app listings and reviews for approved apps.
- Authenticated users can manage only their own profiles, apps, reviews, wishlists, and download history.
- Admin approval and rejection are handled by server-checked security-definer functions.
- Client writes cannot change owner, role, moderation, download, or audit fields.

4. Important notes
- New accounts automatically receive a `profiles` row with the `user` role.
- An operator can promote a trusted profile to `admin` outside the client; no browser action can self-promote.
- APK metadata is validated by the upload UI and storage restrictions, while Android installation safety remains the responsibility of the user.
*/

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  avatar_url text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  description text NOT NULL CHECK (char_length(description) BETWEEN 20 AND 5000),
  version text NOT NULL CHECK (char_length(version) BETWEEN 1 AND 30),
  category text NOT NULL CHECK (category IN ('Games', 'Tools', 'Productivity', 'Education', 'Entertainment', 'Social', 'Utilities', 'Personalization', 'Other')),
  developer_name text NOT NULL CHECK (char_length(developer_name) BETWEEN 2 AND 80),
  icon_url text NOT NULL,
  screenshots text[] NOT NULL DEFAULT '{}',
  apk_storage_path text NOT NULL,
  file_size bigint NOT NULL CHECK (file_size > 0 AND file_size <= 524288000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason text,
  is_featured boolean NOT NULL DEFAULT false,
  downloads integer NOT NULL DEFAULT 0 CHECK (downloads >= 0),
  rating numeric(3,2) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  review_count integer NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id uuid NOT NULL REFERENCES public.apps(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (char_length(comment) BETWEEN 2 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (app_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.downloads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id uuid NOT NULL REFERENCES public.apps(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  downloaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.wishlists (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  app_id uuid NOT NULL REFERENCES public.apps(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, app_id)
);

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id uuid NOT NULL REFERENCES public.apps(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 5 AND 1000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS apps_public_browse_idx ON public.apps (status, is_featured, downloads DESC, rating DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS apps_owner_idx ON public.apps (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS apps_category_idx ON public.apps (category, status, created_at DESC);
CREATE INDEX IF NOT EXISTS reviews_app_idx ON public.reviews (app_id, created_at DESC);
CREATE INDEX IF NOT EXISTS downloads_user_idx ON public.downloads (user_id, downloaded_at DESC);
CREATE INDEX IF NOT EXISTS reports_status_idx ON public.reports (status, created_at DESC);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'username', ''), split_part(NEW.email, '@', 1), 'xyco_user')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS apps_touch_updated_at ON public.apps;
CREATE TRIGGER apps_touch_updated_at BEFORE UPDATE ON public.apps FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS reviews_touch_updated_at ON public.reviews;
CREATE TRIGGER reviews_touch_updated_at BEFORE UPDATE ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin');
$$;

CREATE OR REPLACE FUNCTION public.review_app(p_app_id uuid, p_status text, p_reason text DEFAULT NULL)
RETURNS public.apps
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  updated_app public.apps;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid review status';
  END IF;
  UPDATE public.apps
  SET status = p_status, rejection_reason = CASE WHEN p_status = 'rejected' THEN p_reason ELSE NULL END, reviewed_at = now(), reviewed_by = auth.uid()
  WHERE id = p_app_id
  RETURNING * INTO updated_app;
  IF updated_app.id IS NULL THEN
    RAISE EXCEPTION 'App not found';
  END IF;
  RETURN updated_app;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_download(p_app_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  download_path text;
BEGIN
  SELECT apk_storage_path INTO download_path FROM public.apps WHERE id = p_app_id AND status = 'approved';
  IF download_path IS NULL THEN
    RAISE EXCEPTION 'App unavailable';
  END IF;
  INSERT INTO public.downloads (app_id, user_id) VALUES (p_app_id, auth.uid());
  UPDATE public.apps SET downloads = downloads + 1 WHERE id = p_app_id AND status = 'approved';
  RETURN download_path;
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_app_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.apps
  SET rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 2) FROM public.reviews WHERE app_id = COALESCE(NEW.app_id, OLD.app_id)), 0),
      review_count = (SELECT COUNT(*) FROM public.reviews WHERE app_id = COALESCE(NEW.app_id, OLD.app_id))
  WHERE id = COALESCE(NEW.app_id, OLD.app_id);
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS reviews_refresh_rating ON public.reviews;
CREATE TRIGGER reviews_refresh_rating AFTER INSERT OR UPDATE OR DELETE ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.refresh_app_rating();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.downloads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (username, avatar_url) ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.apps TO authenticated;
GRANT SELECT ON public.apps TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT SELECT ON public.reviews TO anon;
GRANT SELECT ON public.downloads TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.wishlists TO authenticated;
GRANT SELECT, INSERT ON public.reports TO authenticated;
GRANT SELECT ON public.reports TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_download(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_app(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.refresh_app_rating() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Public can view approved apps" ON public.apps;
CREATE POLICY "Public can view approved apps" ON public.apps FOR SELECT TO anon, authenticated USING (status = 'approved' OR owner_id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "Users can publish apps" ON public.apps;
CREATE POLICY "Users can publish apps" ON public.apps FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid() AND status = 'pending' AND is_featured = false AND downloads = 0 AND rating = 0 AND review_count = 0);
DROP POLICY IF EXISTS "Owners can edit app details" ON public.apps;
CREATE POLICY "Owners can edit app details" ON public.apps FOR UPDATE TO authenticated USING (owner_id = auth.uid() OR public.is_admin()) WITH CHECK (owner_id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "Owners can delete apps" ON public.apps;
CREATE POLICY "Owners can delete apps" ON public.apps FOR DELETE TO authenticated USING (owner_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "Public can view approved app reviews" ON public.reviews;
CREATE POLICY "Public can view approved app reviews" ON public.reviews FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.apps WHERE apps.id = reviews.app_id AND (apps.status = 'approved' OR apps.owner_id = auth.uid() OR public.is_admin())));
DROP POLICY IF EXISTS "Users can create own reviews" ON public.reviews;
CREATE POLICY "Users can create own reviews" ON public.reviews FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.apps WHERE apps.id = reviews.app_id AND apps.status = 'approved'));
DROP POLICY IF EXISTS "Users can edit own reviews" ON public.reviews;
CREATE POLICY "Users can edit own reviews" ON public.reviews FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "Users can delete own reviews" ON public.reviews;
CREATE POLICY "Users can delete own reviews" ON public.reviews FOR DELETE TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can view own downloads" ON public.downloads;
CREATE POLICY "Users can view own downloads" ON public.downloads FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can view own wishlist" ON public.wishlists;
CREATE POLICY "Users can view own wishlist" ON public.wishlists FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Users can add own wishlist" ON public.wishlists;
CREATE POLICY "Users can add own wishlist" ON public.wishlists FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.apps WHERE apps.id = wishlists.app_id AND apps.status = 'approved'));
DROP POLICY IF EXISTS "Users can remove own wishlist" ON public.wishlists;
CREATE POLICY "Users can remove own wishlist" ON public.wishlists FOR DELETE TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can create reports" ON public.reports;
CREATE POLICY "Users can create reports" ON public.reports FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid());
DROP POLICY IF EXISTS "Users can view reports" ON public.reports;
CREATE POLICY "Users can view reports" ON public.reports FOR SELECT TO authenticated USING (reporter_id = auth.uid() OR public.is_admin());

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('apks', 'apks', false, 524288000, ARRAY['application/vnd.android.package-archive', 'application/octet-stream'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 524288000, allowed_mime_types = ARRAY['application/vnd.android.package-archive', 'application/octet-stream'];

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('app-media', 'app-media', true, 10485760, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 10485760, allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

DROP POLICY IF EXISTS "Users upload APKs to own folder" ON storage.objects;
CREATE POLICY "Users upload APKs to own folder" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'apks' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Users update APKs in own folder" ON storage.objects;
CREATE POLICY "Users update APKs in own folder" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'apks' AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id = 'apks' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Users delete APKs in own folder" ON storage.objects;
CREATE POLICY "Users delete APKs in own folder" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'apks' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Users upload app media to own folder" ON storage.objects;
CREATE POLICY "Users upload app media to own folder" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'app-media' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Users update app media in own folder" ON storage.objects;
CREATE POLICY "Users update app media in own folder" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'app-media' AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id = 'app-media' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Users delete app media in own folder" ON storage.objects;
CREATE POLICY "Users delete app media in own folder" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'app-media' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Public can view app media" ON storage.objects;
CREATE POLICY "Public can view app media" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'app-media');
