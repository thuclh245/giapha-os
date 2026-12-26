-- Chạy toàn tệp trong Supabase SQL Editor. Giữ đọc công khai cho getPublicUrl.
-- Hoàn lại bằng cách chạy riêng phần trong chú thích sau (khôi phục quyền cũ).
/*
DROP POLICY IF EXISTS "Users can upload avatars." ON storage.objects;
CREATE POLICY "Users can upload avatars." ON storage.objects FOR INSERT WITH CHECK ( bucket_id = 'avatars' AND auth.role() = 'authenticated' );

DROP POLICY IF EXISTS "Users can update avatars." ON storage.objects;
CREATE POLICY "Users can update avatars." ON storage.objects FOR UPDATE USING ( bucket_id = 'avatars' AND auth.role() = 'authenticated' );

DROP POLICY IF EXISTS "Users can delete avatars." ON storage.objects;
CREATE POLICY "Users can delete avatars." ON storage.objects FOR DELETE USING ( bucket_id = 'avatars' AND auth.role() = 'authenticated' );
*/
BEGIN;
DROP POLICY IF EXISTS "Users can upload avatars." ON storage.objects;
CREATE POLICY "Users can upload avatars." ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'avatars' AND EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()
    AND p.is_active AND p.role IN ('admin', 'editor')
));

DROP POLICY IF EXISTS "Users can update avatars." ON storage.objects;
CREATE POLICY "Users can update avatars." ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'avatars' AND EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()
    AND p.is_active AND p.role IN ('admin', 'editor')
))
WITH CHECK (bucket_id = 'avatars' AND EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()
    AND p.is_active AND p.role IN ('admin', 'editor')
));

DROP POLICY IF EXISTS "Users can delete avatars." ON storage.objects;
CREATE POLICY "Users can delete avatars." ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'avatars' AND EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()
    AND p.is_active AND p.role IN ('admin', 'editor')
));

COMMIT;
