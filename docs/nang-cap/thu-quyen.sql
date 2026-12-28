-- Chỉ dùng trong cơ sở dữ liệu giả của thu-nghiem.sh.
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
CREATE SCHEMA thu;
GRANT USAGE ON SCHEMA thu TO anon,authenticated;
CREATE FUNCTION thu.cam(lenh text) RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 EXECUTE lenh;
 RAISE EXCEPTION 'Lệnh đáng lẽ bị từ chối: %',lenh USING ERRCODE='P0004';
EXCEPTION WHEN insufficient_privilege OR raise_exception THEN RETURN;
END;
$$;
CREATE FUNCTION thu.khong_quan_tri() RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 PERFORM thu.cam('SELECT * FROM public.get_admin_users()');
 PERFORM thu.cam('SELECT public.set_user_role(auth.uid(),''admin'')');
 PERFORM thu.cam('SELECT public.set_user_active_status(auth.uid(),true)');
 PERFORM thu.cam('SELECT public.admin_create_user(''x@example.invalid'',''test-only'',''admin'',true)');
 PERFORM thu.cam('SELECT public.delete_user(''00000000-0000-0000-0000-000000000003'')');
 PERFORM thu.cam('SELECT public.duyet_dang_ky(''00000000-0000-0000-0000-000000000005'',''10000000-0000-0000-0000-000000000001'')');
 PERFORM thu.cam('SELECT public.them_va_duyet(''00000000-0000-0000-0000-000000000005'',''10000000-0000-0000-0000-000000000001'',''male'')');
 PERFORM thu.cam('UPDATE public.profiles SET role=''admin'',is_active=true WHERE id=auth.uid()');
 PERFORM thu.cam('SELECT email FROM auth.users');
 BEGIN
  PERFORM public.import_gia_pha('{}');
  RAISE EXCEPTION 'Gọi được phục hồi';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$$;
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('00000000-0000-0000-0000-000000000005','cho@example.invalid','{"role":"admin","is_active":true,"vai":"con","ho_ten":"Thử","ten_lien_quan":"Thử A"}'),
 ('00000000-0000-0000-0000-000000000006','moi@example.invalid','{"vai":"con","ho_ten":"Thử B","ten_lien_quan":"Thử A"}');
DO $$
BEGIN
 PERFORM thu.cam('DELETE FROM auth.users WHERE id=''00000000-0000-0000-0000-000000000001''');
 PERFORM thu.cam('UPDATE public.profiles SET is_active=false WHERE role=''admin'' AND is_active');
 ASSERT (SELECT count(*)=1 FROM public.profiles WHERE role='admin' AND is_active);
END;
$$;

UPDATE public.persons SET note='Liên hệ cô Chi: 0900000000' WHERE id='10000000-0000-0000-0000-000000000002';
SET LOCAL ROLE anon;
DO $$
DECLARE tree jsonb := public.gia_pha_cong_khai(); t text;
BEGIN
 ASSERT jsonb_array_length(tree->'persons')=2 AND jsonb_array_length(tree->'relationships')=1;
 ASSERT tree::text !~ '0900|kín|anh-rieng|birth_year|death_|avatar_url|other_names|adopted_child|phone_number|current_residence|occupation|email|created_at|updated_at';
 ASSERT tree->'persons' @> '[{"note":"Người đứng đầu Chi 3","is_deceased":false}]';
 ASSERT tree->'relationships'->0->>'type'='biological_child';
 FOREACH t IN ARRAY ARRAY['persons','relationships','person_details_private','profiles','dang_ky','custom_events','gallery_items'] LOOP
  PERFORM thu.cam('SELECT * FROM public.'||t);
 END LOOP;
 ASSERT NOT EXISTS(SELECT FROM storage.objects);
 PERFORM thu.cam('SELECT public.ho_so_cua_toi()');
 PERFORM thu.khong_quan_tri();
END;
$$;

SET LOCAL ROLE authenticated;
-- Quản trị viên bị khóa và người chờ duyệt.
DO $$
DECLARE i int;
BEGIN
 FOR i IN 4..5 LOOP
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000'||i,true);
  ASSERT NOT public.is_admin() AND NOT public.is_thanh_vien() AND NOT public.is_editor();
  ASSERT (SELECT count(*)=1 AND bool_and(id=auth.uid() AND NOT is_active) FROM public.profiles);
  ASSERT (SELECT count(*)=i-4 FROM public.dang_ky);
  ASSERT NOT EXISTS(SELECT FROM public.persons) AND NOT EXISTS(SELECT FROM public.relationships);
  ASSERT NOT EXISTS(SELECT FROM public.person_details_private) AND NOT EXISTS(SELECT FROM public.custom_events);
  ASSERT NOT EXISTS(SELECT FROM public.gallery_items) AND NOT EXISTS(SELECT FROM storage.objects);
  ASSERT public.ho_so_cua_toi() IS NULL;
  PERFORM thu.cam('INSERT INTO storage.objects(bucket_id,name) VALUES (''gallery'',''cam.jpg'')');
  PERFORM thu.cam('INSERT INTO public.custom_events(name,event_date) VALUES (''x'',current_date)');
  PERFORM thu.cam('INSERT INTO public.persons(full_name,gender) VALUES (''x'',''male'')');
  PERFORM thu.khong_quan_tri();
 END LOOP;
END;
$$;

SET LOCAL request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
DO $$
BEGIN
 ASSERT public.is_thanh_vien() AND NOT public.is_admin() AND NOT public.is_editor();
 ASSERT (SELECT count(*)=2 FROM public.persons) AND (SELECT count(*)=1 FROM public.relationships);
 ASSERT (SELECT count(*)=1 FROM public.profiles) AND NOT EXISTS(SELECT FROM public.dang_ky);
 ASSERT NOT EXISTS(SELECT FROM public.person_details_private) AND public.ho_so_cua_toi() IS NULL;
 ASSERT (SELECT count(*)=2 FROM storage.objects) AND (SELECT count(*)=1 FROM public.gallery_items);
 PERFORM thu.khong_quan_tri();
 PERFORM thu.cam('INSERT INTO public.persons(full_name,gender) VALUES (''x'',''male'')');
 PERFORM thu.cam('SELECT public.sua_ho_so_cua_toi(''{}'')');
 UPDATE public.persons SET full_name='x';
 ASSERT NOT FOUND;
 UPDATE public.custom_events SET name='Đã sửa';
 ASSERT FOUND;
 INSERT INTO storage.objects(bucket_id,name) VALUES ('gallery','thu.jpg');
 DELETE FROM storage.objects WHERE name='thu.jpg';
 ASSERT FOUND;
END;
$$;

SET LOCAL request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
DO $$
BEGIN
 ASSERT public.is_editor() AND NOT public.is_admin() AND public.is_thanh_vien();
 ASSERT NOT EXISTS(SELECT FROM public.person_details_private);
 PERFORM thu.khong_quan_tri();
 UPDATE public.persons SET birth_order=2;
 ASSERT FOUND;
 UPDATE public.relationships SET note=NULL;
 ASSERT FOUND;
 PERFORM thu.cam('DELETE FROM public.persons WHERE id=''10000000-0000-0000-0000-000000000001''');
 ASSERT (SELECT count(*)=2 FROM public.persons);
 UPDATE public.custom_events SET name='x';
 ASSERT NOT FOUND;
 INSERT INTO storage.objects(bucket_id,name) VALUES ('avatars','thu.jpg');
END;
$$;

SET LOCAL request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
DO $$
DECLARE uid uuid;
BEGIN
 ASSERT public.is_admin() AND public.is_thanh_vien();
 ASSERT (SELECT count(email)=6 FROM public.get_admin_users()) AND (SELECT count(*)=2 FROM public.dang_ky);
 ASSERT (SELECT count(*)=2 FROM public.person_details_private);
 PERFORM thu.cam('SELECT public.set_user_role(auth.uid(),''member'')');
 PERFORM thu.cam('SELECT public.set_user_active_status(auth.uid(),false)');
 PERFORM thu.cam('SELECT public.set_user_active_status(''00000000-0000-0000-0000-000000000005'',true)');
 uid:=public.admin_create_user('tam@example.invalid','test-only','member',true);
 PERFORM public.set_user_role(uid,'editor');
 ASSERT EXISTS(SELECT FROM public.profiles WHERE id=uid AND role='editor' AND is_active);
 PERFORM public.delete_user(uid);
 PERFORM public.duyet_dang_ky('00000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000001');
 PERFORM thu.cam('SELECT public.duyet_dang_ky(''00000000-0000-0000-0000-000000000006'',''10000000-0000-0000-0000-000000000001'')');
 PERFORM public.them_va_duyet('00000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000001','male');
 ASSERT NOT EXISTS(SELECT FROM public.dang_ky);
 -- Chỉ thử phục hồi trong giao dịch sẽ hủy.
 PERFORM public.import_gia_pha(jsonb_build_object('persons',(SELECT jsonb_agg(p) FROM public.persons p),
  'relationships',(SELECT jsonb_agg(r) FROM public.relationships r),
  'person_details_private',(SELECT jsonb_agg(d) FROM public.person_details_private d),
  'custom_events',(SELECT jsonb_agg(e) FROM public.custom_events e)));
END;
$$;

SET LOCAL request.jwt.claim.sub='00000000-0000-0000-0000-000000000005';
DO $$
BEGIN
 ASSERT public.is_thanh_vien() AND NOT public.is_admin();
 ASSERT public.ho_so_cua_toi()->>'phone_number'='kín';
 ASSERT NOT EXISTS(SELECT FROM public.person_details_private);
 PERFORM thu.cam('SELECT public.sua_ho_so_cua_toi(''{"role":"admin"}'')');
 PERFORM public.sua_ho_so_cua_toi('{"occupation":"Thử"}');
 ASSERT public.ho_so_cua_toi()->>'occupation'='Thử';
 INSERT INTO storage.objects(bucket_id,name) VALUES ('avatars','10000000-0000-0000-0000-000000000001/t.jpg');
 PERFORM thu.cam('INSERT INTO storage.objects(bucket_id,name) VALUES (''avatars'',''10000000-0000-0000-0000-000000000002/t.jpg'')');
END;
$$;
ROLLBACK;
