/*
# Tighten XYCO STORE client permissions

1. Permission changes
- Anonymous visitors can only read marketplace-facing app columns.
- Authenticated app owners can insert and edit only listing content and uploaded asset references.
- Moderation state, featured state, owner identity, download totals, ratings, review totals, and audit fields are server-controlled.
- Reviews can only change their rating and comment after creation.
- Reports can only be created with an app and reason; reporter identity and moderation state remain server-controlled.

2. Security notes
- These column grants complement row-level policies. A caller cannot use a crafted browser request to promote an app, change its owner, inflate downloads, or rewrite moderation state.
- The private APK storage path is no longer selectable by anonymous visitors.
*/

REVOKE SELECT ON public.apps FROM anon;
GRANT SELECT (id, name, description, version, category, developer_name, icon_url, screenshots, file_size, status, is_featured, downloads, rating, review_count, created_at, updated_at) ON public.apps TO anon;

REVOKE INSERT ON public.apps FROM authenticated;
GRANT INSERT (id, name, description, version, category, developer_name, icon_url, screenshots, apk_storage_path, file_size) ON public.apps TO authenticated;
REVOKE UPDATE ON public.apps FROM authenticated;
GRANT UPDATE (name, description, version, category, developer_name, icon_url, screenshots, apk_storage_path, file_size) ON public.apps TO authenticated;

REVOKE UPDATE ON public.reviews FROM authenticated;
GRANT UPDATE (rating, comment) ON public.reviews TO authenticated;

REVOKE INSERT ON public.reports FROM authenticated;
GRANT INSERT (app_id, reason) ON public.reports TO authenticated;
