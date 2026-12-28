#!/usr/bin/env bash
# Chỉ dùng PostgreSQL tạm, dữ liệu giả. Không gắn thư mục máy chủ vào Docker.
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd)
old=${1:?Hãy truyền thư mục bản cũ hoặc thư mục docs cũ}
if [[ -f "$old/docs/schema.sql" ]]; then old=$old/docs; fi
[[ -r "$old/schema.sql" ]] || { echo "Không tìm thấy schema cũ" >&2; exit 1; }
migration="$here/../migrations/20261226_xem_cong_khai_va_duyet.sql"
cid=
cleanup() {
  if [[ -n "$cid" ]]; then docker rm -fv "$cid" >/dev/null; fi
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP
cid=$(docker create --pull=never --network none --name "gia-pha-thu-$$-$RANDOM-$RANDOM" \
  --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust \
  -e POSTGRES_INITDB_ARGS='--encoding=UTF8 --locale=C' postgres:16-alpine -c fsync=off)
docker start "$cid" >/dev/null
until docker exec "$cid" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do
  if (( SECONDS > 25 )); then echo 'PostgreSQL chưa sẵn sàng' >&2; exit 1; fi
  sleep 0.25
done
sql() {
  docker exec -i -e 'PGOPTIONS=-c client_min_messages=warning -c statement_timeout=10000' "$cid" \
    psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d "$1"
}
sql postgres <<'SQL'
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE DATABASE cu;
CREATE DATABASE moi;
SQL
for db in cu moi; do
  sql "$db" <<'SQL'
CREATE SCHEMA extensions;
CREATE SCHEMA auth;
CREATE SCHEMA storage;
CREATE SCHEMA supabase_migrations;
CREATE TABLE supabase_migrations.schema_migrations(version text PRIMARY KEY);
INSERT INTO supabase_migrations.schema_migrations VALUES ('20260524');
CREATE TABLE auth.users(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), instance_id uuid, aud text, role text, email varchar UNIQUE,
 encrypted_password text, email_confirmed_at timestamptz, last_sign_in_at timestamptz,
 confirmation_token text, recovery_token text, email_change_token_new text, email_change_token_current text,
 reauthentication_token text, email_change text, phone_change text, phone_change_token text,
 raw_app_meta_data jsonb, raw_user_meta_data jsonb, created_at timestamptz DEFAULT now(), updated_at timestamptz
);
CREATE TABLE auth.identities(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES auth.users ON DELETE CASCADE);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_user::text $$;
CREATE TABLE storage.buckets(id text PRIMARY KEY, name text, public boolean,
 file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets,
 name text, owner uuid DEFAULT auth.uid(), UNIQUE(bucket_id,name));
CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
 SELECT (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1]
$$;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA auth,storage TO anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO anon,authenticated,service_role;
SQL
done
sql cu < "$old/schema.sql"
sql cu <<'SQL'
INSERT INTO auth.users(id,email) VALUES ('00000000-0000-0000-0000-000000000001','admin@example.invalid');
INSERT INTO auth.users(id,email)
 SELECT ('00000000-0000-0000-0000-00000000000'||i)::uuid,i||'@example.invalid' FROM generate_series(2,4) i;
INSERT INTO auth.identities(user_id) SELECT id FROM auth.users;
UPDATE public.profiles SET role='editor' WHERE id='00000000-0000-0000-0000-000000000003';
UPDATE public.profiles SET role='admin',is_active=false WHERE id='00000000-0000-0000-0000-000000000004';
INSERT INTO public.persons(id,full_name,gender,generation,birth_year,death_lunar_day,avatar_url,note) VALUES
 ('10000000-0000-0000-0000-000000000001','Người thử A','male',1,1901,0,'anh-rieng','Người đứng đầu Chi 3, kín'),
 ('10000000-0000-0000-0000-000000000002','Người thử B','female',2,NULL,5,NULL,NULL);
INSERT INTO public.relationships(person_a,person_b,type,note) VALUES
 ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','adopted_child','kín');
INSERT INTO public.person_details_private(person_id,phone_number,occupation,current_residence)
 SELECT id,'kín','kín','kín' FROM public.persons;
INSERT INTO public.custom_events(name,event_date,created_by) VALUES ('kín','2026-01-01','00000000-0000-0000-0000-000000000002');
INSERT INTO public.gallery_items(title,image_url,created_by) VALUES ('kín','anh-rieng','00000000-0000-0000-0000-000000000002');
INSERT INTO storage.objects(bucket_id,name) VALUES ('gallery','a.jpg'),('avatars','b.jpg');
SQL
# Sao riêng nền cũ trước khi nâng để thử biến thể có các bản vá rời.
sql postgres <<'SQL'
CREATE DATABASE lich_su TEMPLATE cu;
SQL
report() {
  local rows
  rows=$(sql "${2:-cu}" < "$here/$1") || return 1
  awk -F'|' 'NF!=3 || $3!="t" || $2=="" {print "Không đạt: "$0 > "/dev/stderr"; bad=1}
    /^SHA256 / {if(length($2)!=64) bad=1; n++} END {exit (bad || n<10)}' <<< "$rows" || return 1
  grep -E '^(SHA256|Dòng) ' <<< "$rows" | LC_ALL=C sort
}
before=$(report 1-kiem-truoc.sql) || exit 1
sql cu < "$migration"
sql cu < "$migration"
after=$(report 2-kiem-sau.sql) || exit 1
diff -u <(printf '%s\n' "$before") <(grep -v ' public.dang_ky|' <<< "$after")
grep -qx 'Dòng public.dang_ky|0|t' <<< "$after"
echo 'Đạt • nâng hai lần, số dòng và SHA256'
sql moi < "$here/../schema.sql"
dump() {
  docker exec "$cid" pg_dump -U postgres --schema-only "$1" | sed -E '/^\\(un)?restrict /d'
}
upgraded=$(dump cu)
fresh=$(dump moi)
diff -u <(printf '%s\n' "$fresh") <(printf '%s\n' "$upgraded")
echo 'Đạt • cấu trúc, hàm, trigger, quyền và RLS như cài mới'
sql cu < "$here/thu-quyen.sql"
echo 'Đạt • khách, thành viên, biên tập viên, quản trị viên, tài khoản khóa và chờ duyệt'

sql lich_su <<'SQL'
ALTER TABLE public.persons ALTER death_lunar_year TYPE smallint,
 ALTER death_lunar_month TYPE smallint, ALTER death_lunar_day TYPE smallint;
SQL
sql lich_su < "$here/../migrations/20261223_import_gia_pha.sql"
sql lich_su < "$here/../migrations/20261223_quyen_anh_dai_dien.sql"
legacy=$(report 1-kiem-truoc.sql lich_su)
diff -u <(printf '%s\n' "$before") <(printf '%s\n' "$legacy")
sql lich_su < "$migration"
patched=$(report 2-kiem-sau.sql lich_su)
diff -u <(printf '%s\n' "$after") <(printf '%s\n' "$patched")
variant=$(dump lich_su)
diff -u <(printf '%s\n' "$fresh") <(printf '%s\n' "$variant")
echo 'Đạt • ngày âm smallint và cả hai bản 23/12'
