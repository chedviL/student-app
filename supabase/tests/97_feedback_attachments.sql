-- v11: feedback attachments bucket and its policies
\i supabase/tests/assert.sql
INSERT INTO auth.users (id, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'a@test'),
  ('22222222-2222-2222-2222-222222222222', 'b@test');
INSERT INTO storage.buckets (id, name) VALUES ('other-bucket', 'other-bucket');
-- a file of user B, put there as the platform would
INSERT INTO storage.objects (bucket_id, name, owner_id)
  VALUES ('feedback-attachments', '22222222-2222-2222-2222-222222222222/2026-12-22/b.png', '22222222-2222-2222-2222-222222222222');

-- bucket settings
SELECT pg_temp.eq((SELECT public FROM storage.buckets WHERE id = 'feedback-attachments'), false, 'bucket is private');
SELECT pg_temp.eq((SELECT file_size_limit FROM storage.buckets WHERE id = 'feedback-attachments'), 10485760::bigint, '10 MB limit');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'feedback-attachments' AND 'image/png' = ANY(allowed_mime_types)), 'png allowed');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'feedback-attachments' AND 'application/pdf' = ANY(allowed_mime_types)), 'pdf allowed');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'feedback-attachments' AND 'text/html' = ANY(allowed_mime_types)), 'html not allowed');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'feedback-attachments' AND 'application/x-msdownload' = ANY(allowed_mime_types)), 'exe not allowed');
SELECT pg_temp.eq((SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND policyname LIKE 'feedback attachments:%')::int, 2, 'two policies');
SELECT pg_temp.eq((SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND policyname LIKE 'feedback attachments:%' AND cmd IN ('UPDATE','DELETE'))::int, 0, 'no update or delete policy');

-- as user A
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
SELECT set_config('request.jwt.claim.role', 'authenticated', false);
SET ROLE authenticated;
INSERT INTO storage.objects (bucket_id, name, owner_id)
  VALUES ('feedback-attachments', '11111111-1111-1111-1111-111111111111/2026-12-22/a.png', '11111111-1111-1111-1111-111111111111');
SELECT pg_temp.eq((SELECT count(*) FROM storage.objects WHERE name LIKE '11111111-%')::int, 1, 'A uploads into own folder and sees it');
SELECT pg_temp.eq((SELECT count(*) FROM storage.objects WHERE name LIKE '22222222-%')::int, 0, 'A cannot see B''s file');
SELECT pg_temp.raises($$INSERT INTO storage.objects (bucket_id, name) VALUES ('feedback-attachments', '22222222-2222-2222-2222-222222222222/x.png')$$, 'A cannot upload into B''s folder');
SELECT pg_temp.raises($$INSERT INTO storage.objects (bucket_id, name) VALUES ('feedback-attachments', 'x.png')$$, 'A cannot upload outside a folder');
SELECT pg_temp.raises($$INSERT INTO storage.objects (bucket_id, name) VALUES ('other-bucket', '11111111-1111-1111-1111-111111111111/x.png')$$, 'A cannot upload into another bucket');
WITH u AS (UPDATE storage.objects SET name = name || '2' WHERE name LIKE '11111111-%' RETURNING 1)
  SELECT pg_temp.eq((SELECT count(*) FROM u)::int, 0, 'A cannot rename files');
WITH d AS (DELETE FROM storage.objects WHERE name LIKE '11111111-%' RETURNING 1)
  SELECT pg_temp.eq((SELECT count(*) FROM d)::int, 0, 'A cannot delete files');
RESET ROLE;

-- anonymous visitors
SELECT set_config('request.jwt.claim.sub', '', false);
SET ROLE anon;
SELECT pg_temp.eq((SELECT count(*) FROM storage.objects)::int, 0, 'anon sees nothing');
SELECT pg_temp.raises($$INSERT INTO storage.objects (bucket_id, name) VALUES ('feedback-attachments', 'x/y.png')$$, 'anon cannot upload');
RESET ROLE;

-- rollback removes the policies; the bucket stays while it has files
\i supabase/migration_v11_rollback.sql
SELECT pg_temp.eq((SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND policyname LIKE 'feedback attachments:%')::int, 0, 'rollback drops policies');
SELECT pg_temp.eq((SELECT count(*) FROM storage.buckets WHERE id = 'feedback-attachments')::int, 1, 'rollback keeps a bucket that has files');
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
SET ROLE authenticated;
SELECT pg_temp.raises($$INSERT INTO storage.objects (bucket_id, name) VALUES ('feedback-attachments', '11111111-1111-1111-1111-111111111111/z.png')$$, 'after rollback uploads are blocked');
RESET ROLE;
\i supabase/migration_v11_feedback_attachments.sql
SELECT pg_temp.eq((SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND policyname LIKE 'feedback attachments:%')::int, 2, 're-apply after rollback works');
