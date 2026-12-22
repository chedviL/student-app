-- Rollback of v11: stops new uploads and reads through the app.
-- Files already uploaded stay in the bucket (delete them from the Supabase
-- dashboard, Storage, if wanted); the bucket is removed only when empty.
DROP POLICY IF EXISTS "feedback attachments: upload own" ON storage.objects;
DROP POLICY IF EXISTS "feedback attachments: read own" ON storage.objects;
DELETE FROM storage.buckets b
 WHERE b.id = 'feedback-attachments'
   AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = b.id);
