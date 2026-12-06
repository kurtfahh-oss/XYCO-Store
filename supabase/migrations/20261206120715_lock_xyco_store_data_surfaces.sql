/*
# Lock XYCO STORE data surfaces to least privilege

1. Permission changes
- Removes inherited anonymous access from private account, download, wishlist, and report tables.
- Removes inherited write access from profiles and server-owned marketplace fields.
- Separates anonymous public catalog reads from authenticated owner and admin reads.
- Restricts review and wishlist writes to the fields needed by the signed-in user.

2. Policy changes
- Anonymous catalog and review policies no longer call the admin helper.
- Admin-only policy branches remain available to authenticated users through the server-checked helper.

3. Function security
- Only authenticated callers can ask whether their profile is an admin or review an app.
- Public download recording remains available through the approved-download function.
*/

REVOKE ALL ON TABLE public.profiles FROM anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (username, avatar_url) ON public.profiles TO authenticated;

REVOKE ALL ON TABLE public.apps FROM anon, authenticated;
GRANT SELECT (id, name, description, version, category, developer_name, icon_url, screenshots, file_size, status, is_featured, downloads, rating, review_count, created_at, updated_at) ON public.apps TO anon;
GRANT SELECT ON public.apps TO authenticated;
GRANT INSERT (id, name, description, version, category, developer_name, icon_url, screenshots, apk_storage_path, file_size) ON public.apps TO authenticated;
GRANT UPDATE (name, description, version, category, developer_name, icon_url, screenshots, apk_storage_path, file_size) ON public.apps TO authenticated;
GRANT DELETE ON public.apps TO authenticated;

REVOKE ALL ON TABLE public.reviews FROM anon, authenticated;
GRANT SELECT ON public.reviews TO anon, authenticated;
GRANT INSERT (app_id, rating, comment) ON public.reviews TO authenticated;
GRANT UPDATE (rating, comment) ON public.reviews TO authenticated;
GRANT DELETE ON public.reviews TO authenticated;

REVOKE ALL ON TABLE public.downloads FROM anon, authenticated;
GRANT SELECT ON public.downloads TO authenticated;

REVOKE ALL ON TABLE public.wishlists FROM anon, authenticated;
GRANT SELECT ON public.wishlists TO authenticated;
GRANT INSERT (app_id) ON public.wishlists TO authenticated;
GRANT DELETE ON public.wishlists TO authenticated;

REVOKE ALL ON TABLE public.reports FROM anon, authenticated;
GRANT SELECT ON public.reports TO authenticated;
GRANT INSERT (app_id, reason) ON public.reports TO authenticated;

DROP POLICY IF EXISTS "Public can view approved apps" ON public.apps;
DROP POLICY IF EXISTS "Public can view approved app reviews" ON public.reviews;

CREATE POLICY "Anonymous visitors can view approved apps" ON public.apps FOR SELECT TO anon USING (status = 'approved');
CREATE POLICY "Authenticated users can view catalog and own apps" ON public.apps FOR SELECT TO authenticated USING (status = 'approved' OR owner_id = auth.uid() OR public.is_admin());
CREATE POLICY "Anonymous visitors can view approved reviews" ON public.reviews FOR SELECT TO anon USING (EXISTS (SELECT 1 FROM public.apps WHERE apps.id = reviews.app_id AND apps.status = 'approved'));
CREATE POLICY "Authenticated users can view approved reviews" ON public.reviews FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.apps WHERE apps.id = reviews.app_id AND (apps.status = 'approved' OR apps.owner_id = auth.uid() OR public.is_admin())));

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.review_app(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_app(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_download(uuid) TO anon, authenticated;
