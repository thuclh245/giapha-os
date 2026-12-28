-- Chạy cả tệp trong SQL Editor. Chỉ xuất số liệu và tên đối tượng của ứng dụng.
BEGIN READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL DateStyle = 'ISO, YMD';
SET LOCAL search_path = pg_catalog;
WITH
buoc(sau) AS (VALUES (false)),
-- Dấu ? chỉ phần mới. Không truy vấn trực tiếp bảng có thể chưa tồn tại.
bang(ten, cot, so_policy) AS (VALUES
 ('public.profiles','id:uuid role:user_role_enum is_active:bool created_at:timestamptz updated_at:timestamptz ?person_id:uuid',2),
 ('public.persons','id:uuid full_name:text gender:gender_enum birth_year:int4 birth_month:int4 birth_day:int4 death_year:int4 death_month:int4 death_day:int4 death_lunar_year:int4 death_lunar_month:int4 death_lunar_day:int4 is_deceased:bool is_in_law:bool birth_order:int4 generation:int4 other_names:text avatar_url:text note:text created_at:timestamptz updated_at:timestamptz',4),
 ('public.relationships','id:uuid type:relationship_type_enum person_a:uuid person_b:uuid note:text created_at:timestamptz updated_at:timestamptz',4),
 ('public.person_details_private','person_id:uuid phone_number:text occupation:text current_residence:text created_at:timestamptz updated_at:timestamptz',2),
 ('public.custom_events','id:uuid name:text content:text location:text event_date:date created_by:uuid created_at:timestamptz updated_at:timestamptz',4),
 ('public.gallery_items','id:uuid title:text description:text image_url:text event_date:date created_by:uuid created_at:timestamptz',4),
 ('public.dang_ky','user_id:uuid vai:text ho_ten:text ten_lien_quan:text created_at:timestamptz',1),
 ('auth.users','id:uuid email:varchar raw_user_meta_data:jsonb email_confirmed_at:timestamptz last_sign_in_at:timestamptz created_at:timestamptz',NULL),
 ('auth.identities','',NULL),
 ('storage.buckets','id:text name:text public:bool',NULL),
 ('storage.objects','bucket_id:text name:text owner:uuid',8)
),
ds AS (
 SELECT b.*,to_regclass(ten) oid,sau, (sau OR ten <> 'public.dang_ky') bat_buoc FROM bang b CROSS JOIN buoc
),
cot AS (
 SELECT d.ten,d.sau,d.bat_buoc,a.attname::text AS ten_cot,t.typname::text AS kieu
 FROM ds d JOIN pg_attribute a ON a.attrelid=d.oid AND a.attnum>0 AND NOT a.attisdropped
 JOIN pg_type t ON t.oid=a.atttypid
),
loi_cot AS (
 SELECT d.ten, string_agg(x,', ' ORDER BY x) loi
 FROM ds d CROSS JOIN LATERAL unnest(string_to_array(d.cot,' ')) AS q(x)
 LEFT JOIN cot c ON c.ten=d.ten AND c.ten_cot=split_part(ltrim(x,'?'),':',1)
 WHERE (d.bat_buoc OR d.oid IS NOT NULL) AND (d.sau OR left(x,1)<>'?' OR c.kieu IS NOT NULL)
 AND c.kieu IS DISTINCT FROM split_part(x,':',2)
 AND NOT coalesce((NOT d.sau AND x LIKE 'death_lunar_%' AND c.kieu='int2')
   OR (d.ten IN ('auth.users','storage.objects','storage.buckets') AND c.kieu IN ('text','varchar')
       AND split_part(x,':',2) IN ('text','varchar')),false)
 GROUP BY d.ten
),
-- Băm từng dòng, sắp theo mã băm rồi băm cả chuỗi. Giữ cả NULL, dòng trùng và thời gian.
-- Chỉ bỏ khóa person_id mới khi NULL để khớp profiles cũ. Không xuất XML hay dữ liệu dòng.
dem AS MATERIALIZED (
 SELECT ten,CASE WHEN oid IS NOT NULL THEN query_to_xml(format($q$
   SELECT count(*) AS n, encode(sha256(convert_to(coalesce(string_agg(h,'' ORDER BY h COLLATE "C"),''),'UTF8')),'hex') AS bam
   FROM (SELECT encode(sha256(convert_to((%s)::text,'UTF8')),'hex') h FROM %s t) a
 $q$, CASE WHEN ten='public.profiles' THEN
   $p$CASE WHEN to_jsonb(t)->>'person_id' IS NULL THEN to_jsonb(t)-'person_id' ELSE to_jsonb(t) END$p$
   ELSE 'to_jsonb(t)' END,ten),false,false,'') END AS kq
 FROM ds
),
-- Dùng toàn câu SQL cố định, kể cả khi thiếu bảng hoặc cột.
kiem(muc,can,sql) AS (VALUES
 ('Quản trị viên hoạt động',ARRAY['public.profiles','auth.users'],
  $q$SELECT count(*) n FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.role::text='admin' AND p.is_active$q$),
 ('Quản trị viên tổng cộng',ARRAY['public.profiles'],
  $q$SELECT count(*) n FROM public.profiles WHERE role::text='admin'$q$),
 ('Thiếu hồ sơ tài khoản hoặc thiếu tài khoản',ARRAY['public.profiles','auth.users'],
  $q$SELECT count(*) n FROM public.profiles p FULL JOIN auth.users u USING(id) WHERE p.id IS NULL OR u.id IS NULL$q$),
 ('Trùng profiles.person_id',ARRAY['public.profiles'],
  $q$SELECT count(*) n FROM (SELECT to_jsonb(p)->>'person_id' FROM public.profiles p
    WHERE to_jsonb(p)->>'person_id' IS NOT NULL GROUP BY 1 HAVING count(*)>1) a$q$),
 ('Liên kết hồ sơ mồ côi',ARRAY['public.profiles','public.persons'],
  $q$SELECT count(*) n FROM public.profiles p LEFT JOIN public.persons a ON a.id::text=to_jsonb(p)->>'person_id'
    WHERE to_jsonb(p)->>'person_id' IS NOT NULL AND a.id IS NULL$q$),
 ('Quan hệ mồ côi hoặc tự nối',ARRAY['public.relationships','public.persons'],
  $q$SELECT count(*) n FROM public.relationships r LEFT JOIN public.persons a ON a.id=r.person_a
    LEFT JOIN public.persons b ON b.id=r.person_b WHERE a.id IS NULL OR b.id IS NULL OR a.id=b.id$q$),
 ('Trùng bộ quan hệ',ARRAY['public.relationships'],
  $q$SELECT count(*) n FROM (SELECT FROM public.relationships GROUP BY person_a,person_b,type HAVING count(*)>1) a$q$),
 ('Thông tin riêng mồ côi',ARRAY['public.person_details_private','public.persons'],
  $q$SELECT count(*) n FROM public.person_details_private d LEFT JOIN public.persons a ON a.id=d.person_id WHERE a.id IS NULL$q$),
 ('Việc họ thiếu người tạo đã liên kết',ARRAY['public.custom_events','public.profiles'],
  $q$SELECT count(*) n FROM public.custom_events e LEFT JOIN public.profiles p ON p.id=e.created_by WHERE e.created_by IS NOT NULL AND p.id IS NULL$q$),
 ('Ảnh thiếu người tạo đã liên kết',ARRAY['public.gallery_items','auth.users'],
  $q$SELECT count(*) n FROM public.gallery_items g LEFT JOIN auth.users u ON u.id=g.created_by WHERE g.created_by IS NOT NULL AND u.id IS NULL$q$),
 ('Đơn mồ côi hoặc đã kích hoạt',ARRAY['public.dang_ky','public.profiles'],
  $q$SELECT count(*) n FROM public.dang_ky d LEFT JOIN public.profiles p ON p.id=d.user_id WHERE p.id IS NULL OR p.is_active$q$)
),
so AS MATERIALIZED (
 SELECT muc,CASE WHEN NOT EXISTS (SELECT FROM ds d LEFT JOIN loi_cot l USING(ten)
    WHERE ten=ANY(can) AND (d.oid IS NULL OR l.loi IS NOT NULL))
   THEN (xpath('/table/row/n/text()',query_to_xml(sql,false,false,'')))[1]::text::bigint END AS n
 FROM kiem
 WHERE can[1]<>'public.dang_ky' OR (SELECT sau FROM buoc) OR to_regclass('public.dang_ky') IS NOT NULL
),
ham AS (
 SELECT ten,to_regprocedure('public.'||ten) oid, moi,sau FROM buoc CROSS JOIN (VALUES
 ('handle_updated_at()',false),('handle_new_user()',false),('handle_first_user_confirmation()',false),
 ('is_admin()',false),('is_editor()',false),('get_admin_users()',false),('delete_user(uuid)',false),
 ('admin_create_user(text,text,text,boolean)',false),('set_user_role(uuid,text)',false),
 ('set_user_active_status(uuid,boolean)',false),('giu_admin_cuoi()',true),('is_thanh_vien()',true),
 ('gia_pha_cong_khai()',true),('duyet_dang_ky(uuid,uuid)',true),('them_va_duyet(uuid,uuid,text)',true),
 ('ho_so_cua_toi()',true),('sua_ho_so_cua_toi(jsonb)',true),('import_gia_pha(jsonb)',true)) f(ten,moi)
),
chinh_sach AS (
 SELECT d.ten,policyname,cmd,roles,qual,with_check FROM ds d JOIN pg_policies p
 ON p.schemaname||'.'||p.tablename=d.ten
),
moc(ma,dau_hieu) AS (VALUES
 ('20260312015736 ngày âm',(SELECT count(*)=3 FROM cot WHERE ten='public.persons' AND ten_cot LIKE 'death_lunar_%')),
 ('20260320230020 biên tập',(SELECT count(*)=6 FROM chinh_sach WHERE ten IN ('public.persons','public.relationships') AND policyname LIKE 'Admins and Editors%')),
 ('20260524 thư viện',to_regclass('public.gallery_items') IS NOT NULL),
 ('20261223 phục hồi',to_regprocedure('public.import_gia_pha(jsonb)') IS NOT NULL),
 ('20261223 ảnh đại diện',EXISTS(SELECT FROM chinh_sach WHERE ten='storage.objects' AND policyname='Users can upload avatars.' AND with_check LIKE '%is_active%')),
 ('20261226 công khai và duyệt',to_regclass('public.dang_ky') IS NOT NULL AND to_regprocedure('public.gia_pha_cong_khai()') IS NOT NULL
   AND to_regprocedure('public.duyet_dang_ky(uuid,uuid)') IS NOT NULL AND to_regclass('public.profiles_person_unique') IS NOT NULL)
),
lich_su AS MATERIALIZED (
 SELECT CASE WHEN to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
 query_to_xml($q$SELECT version FROM supabase_migrations.schema_migrations WHERE version IN
 ('20260312015736','20260320230020','20260524','20261223','20261226')$q$,false,false,'') END AS xml_data
),
bao_cao(hang_muc,ket_qua,dat) AS (
 SELECT 'Bảng '||d.ten, CASE WHEN d.oid IS NULL THEN 'Chưa có' ELSE
   (SELECT count(*)::text FROM cot c WHERE c.ten=d.ten)||' cột'||CASE WHEN r.relrowsecurity THEN ', RLS bật' ELSE ', RLS tắt' END END,
   CASE WHEN d.oid IS NULL THEN NOT bat_buoc ELSE so_policy IS NULL OR r.relrowsecurity END
 FROM ds d LEFT JOIN pg_class r ON r.oid=d.oid
 UNION ALL SELECT 'Cột '||ten,string_agg(ten_cot||':'||kieu,', ' ORDER BY ten_cot),true FROM cot GROUP BY ten
 UNION ALL SELECT 'Cột thiếu hoặc sai kiểu '||ten,loi,false FROM loi_cot
 UNION ALL SELECT 'Dòng '||ten,(xpath('/table/row/n/text()',kq))[1]::text,true FROM dem WHERE kq IS NOT NULL
 UNION ALL SELECT 'SHA256 '||ten,(xpath('/table/row/bam/text()',kq))[1]::text,true FROM dem WHERE kq IS NOT NULL
 UNION ALL SELECT muc,coalesce(n::text,'Thiếu bảng/cột'),coalesce(CASE WHEN muc LIKE 'Quản trị%' THEN n>0 ELSE n=0 END,false) FROM so
 UNION ALL SELECT 'Enum '||ten,coalesce(ds_enum,'Thiếu'),ds_enum IS NOT DISTINCT FROM mau
 FROM (VALUES ('gender_enum','male,female,other'),('relationship_type_enum','marriage,biological_child,adopted_child'),
   ('user_role_enum','admin,editor,member')) e(ten,mau)
 CROSS JOIN LATERAL (SELECT string_agg(enumlabel,',' ORDER BY enumsortorder) ds_enum FROM pg_enum WHERE enumtypid=to_regtype('public.'||ten)) t
 UNION ALL SELECT 'Hàm '||h.ten, CASE WHEN p.oid IS NULL THEN 'Chưa có' WHEN p.prosecdef THEN 'Definer' ELSE 'Invoker' END,
   CASE WHEN p.oid IS NULL THEN moi AND NOT sau ELSE NOT sau OR (
     (NOT p.prosecdef OR coalesce('search_path=pg_catalog'=ANY(p.proconfig),false))
     AND has_function_privilege('anon',p.oid,'EXECUTE')=(h.ten='gia_pha_cong_khai()')
     AND has_function_privilege('authenticated',p.oid,'EXECUTE')=(p.prorettype<>'trigger'::regtype)) END
 FROM ham h LEFT JOIN pg_proc p ON p.oid=h.oid
 UNION ALL SELECT 'Policy '||d.ten,coalesce(string_agg(c.policyname||' ['||c.cmd||' '||array_to_string(c.roles,',')||']',', ' ORDER BY c.policyname),'Chưa có'),
   (NOT d.bat_buoc AND d.oid IS NULL) OR (count(c.policyname)=d.so_policy AND (NOT d.sau OR bool_and(c.roles=ARRAY['authenticated']::name[])))
 FROM ds d LEFT JOIN chinh_sach c ON c.ten=d.ten WHERE d.so_policy IS NOT NULL GROUP BY d.ten,d.oid,d.so_policy,d.bat_buoc,d.sau
 UNION ALL SELECT 'Trigger '||ten,CASE WHEN t.oid IS NULL THEN 'Chưa có' ELSE t.tgenabled::text END,
   CASE WHEN t.oid IS NULL THEN ten='tr_giu_admin_cuoi' AND NOT sau ELSE t.tgenabled IN ('O','A') AND t.tgfoid=to_regprocedure('public.'||fn||'()') END
 FROM buoc CROSS JOIN (VALUES ('auth.users','on_auth_user_created','handle_new_user'),
   ('auth.users','on_auth_user_created_confirm','handle_first_user_confirmation'),('public.profiles','tr_giu_admin_cuoi','giu_admin_cuoi'),
   ('public.profiles','tr_profiles_updated_at','handle_updated_at'),('public.persons','tr_persons_updated_at','handle_updated_at'),
   ('public.relationships','tr_relationships_updated_at','handle_updated_at'),('public.custom_events','tr_custom_events_updated_at','handle_updated_at'),
   ('public.person_details_private','tr_person_details_private_updated_at','handle_updated_at')) v(tbl,ten,fn)
 LEFT JOIN pg_trigger t ON t.tgrelid=to_regclass(tbl) AND t.tgname=ten
 UNION ALL SELECT 'Bucket '||b.ten,coalesce(trang_thai,'Thiếu'),trang_thai IS NOT NULL
 FROM (VALUES ('avatars'),('gallery')) b(ten)
 CROSS JOIN LATERAL (SELECT CASE WHEN to_regclass('storage.buckets') IS NOT NULL AND NOT EXISTS
   (SELECT FROM loi_cot WHERE ten='storage.buckets') THEN (xpath('/table/row/s/text()',query_to_xml(
   format($q$SELECT CASE WHEN public THEN 'Công khai qua URL' ELSE 'Riêng tư' END s FROM storage.buckets WHERE id=%L$q$,b.ten),
   false,false,'')))[1]::text END trang_thai) z
 UNION ALL SELECT 'Mã hóa mật khẩu', 'extensions.crypt và extensions.gen_salt',
   to_regprocedure('extensions.crypt(text,text)') IS NOT NULL AND to_regprocedure('extensions.gen_salt(text)') IS NOT NULL
 UNION ALL SELECT 'Kiểu admin_user_data',coalesce(cac_cot,'Thiếu'),cac_cot='id,email,role,created_at,is_active,person_id,vai,ho_ten,ten_lien_quan'
   OR (NOT sau AND cac_cot='id,email,role,created_at,is_active')
 FROM buoc CROSS JOIN (SELECT string_agg(attname,',' ORDER BY attnum) cac_cot FROM pg_attribute
  WHERE attrelid=to_regclass('public.admin_user_data') AND attnum>0 AND NOT attisdropped) f
 UNION ALL SELECT 'Khóa ngoại profiles.person_id','persons.id, xóa người thì bỏ liên kết', EXISTS (
   SELECT FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
   JOIN pg_attribute b ON b.attrelid=c.confrelid AND b.attnum=c.confkey[1]
   WHERE c.contype='f' AND c.convalidated AND c.confdeltype='n' AND c.conrelid=to_regclass('public.profiles')
   AND c.confrelid=to_regclass('public.persons') AND a.attname='person_id' AND b.attname='id' AND cardinality(c.conkey)=1)
 FROM buoc WHERE sau OR EXISTS(SELECT FROM cot WHERE ten='public.profiles' AND ten_cot='person_id')
 UNION ALL SELECT 'Migration '||ma,(CASE WHEN dau_hieu THEN 'Có dấu hiệu' ELSE 'Chưa thấy' END)||
   CASE WHEN xml_data IS NULL THEN ', không có sổ' WHEN xpath_exists('/table/row[version="'||split_part(ma,' ',1)||'"]',xml_data)
   THEN ', có mã trong sổ' ELSE ', không thấy mã trong sổ' END, dau_hieu OR (NOT sau AND ma LIKE '202612%')
 FROM moc CROSS JOIN buoc CROSS JOIN lich_su
 UNION ALL SELECT 'Chỉ mục profiles_person_unique',coalesce(pg_get_indexdef(i.indexrelid),'Chưa có'),
   CASE WHEN i.indexrelid IS NULL THEN NOT sau ELSE i.indisunique AND i.indisvalid AND i.indrelid=to_regclass('public.profiles')
    AND pg_get_indexdef(i.indexrelid,1,true)='person_id' AND i.indnkeyatts=1 AND pg_get_expr(i.indpred,i.indrelid)='(person_id IS NOT NULL)' END
 FROM buoc LEFT JOIN pg_index i ON i.indexrelid=to_regclass('public.profiles_person_unique')
 UNION ALL SELECT 'Quyền bảng sau nâng cấp '||ten,'Chỉ tài khoản, theo RLS',
   NOT has_any_column_privilege('anon',oid,'SELECT') AND NOT has_table_privilege('authenticated',oid,'TRIGGER,TRUNCATE')
   AND has_table_privilege('authenticated',oid,'SELECT') AND (ten NOT IN ('public.profiles','public.dang_ky') OR
   NOT has_table_privilege('authenticated',oid,'INSERT,UPDATE,DELETE'))
 FROM ds WHERE sau AND ten LIKE 'public.%' AND oid IS NOT NULL
)
SELECT hang_muc,ket_qua,coalesce(dat,false) AS dat FROM bao_cao ORDER BY hang_muc;
ROLLBACK;
