-- ============================================================================
-- v11: attachments for "דיווח ושיפורים" (feedback reports)
--
-- A PRIVATE storage bucket. A signed-in user can upload only into a folder
-- named after their own user id, and read only their own files. Nobody can
-- read the bucket publicly; the report email carries a time-limited signed
-- link to each file. Files: images, PDF, Word, Excel; up to 10 MB each.
-- Safe to run more than once.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'feedback-attachments', 'feedback-attachments', false, 10485760,
  ARRAY[
    'image/png', 'image/jpeg', 'image/gif', 'image/webp',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "feedback attachments: upload own" ON storage.objects;
CREATE POLICY "feedback attachments: upload own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'feedback-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "feedback attachments: read own" ON storage.objects;
CREATE POLICY "feedback attachments: read own" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'feedback-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
