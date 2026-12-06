/*
# Harden XYCO STORE download flow

1. Function changes
- Fixes `touch_updated_at` to use a fixed `public` search path.
- Revokes direct browser execution of the original `record_download` function.
- Adds `record_download_secure`, which can only be called by the trusted download server route.

2. Download behavior
- The trusted server route supplies the verified signed-in user id when one exists.
- The secure function re-checks that the app is approved, records the event, and increments the count atomically.
- Anonymous downloads remain supported, but callers cannot invoke the counter mutation directly from the public Data API.

3. Security
- Removes anonymous and signed-in browser execution from the privileged counter function.
- Keeps the function search path explicit to prevent caller-controlled object resolution.
- Does not change app rows, user rows, or stored APK data.
*/

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_download(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_download_secure(p_app_id uuid, p_user_id uuid DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  download_path text;
BEGIN
  SELECT apk_storage_path INTO download_path
  FROM public.apps
  WHERE id = p_app_id AND status = 'approved';

  IF download_path IS NULL THEN
    RAISE EXCEPTION 'App unavailable';
  END IF;

  INSERT INTO public.downloads (app_id, user_id)
  VALUES (p_app_id, p_user_id);

  UPDATE public.apps
  SET downloads = downloads + 1
  WHERE id = p_app_id AND status = 'approved';

  RETURN download_path;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_download_secure(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_download_secure(uuid, uuid) TO service_role;
