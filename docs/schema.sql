-- Hoàn lại: trước khi chạy, sao lưu schema, profiles, auth.users và dữ liệu.
-- Nếu cần quay lui sau COMMIT, phục hồi snapshot trước nâng cấp (kể cả policy storage).
BEGIN;
-- ==========================================
-- GIAPHA-OS DATABASE SCHEMA
-- ==========================================

-- EXTENSIONS
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ENUMS
-- Gender types for family members
DO $$ BEGIN
    CREATE TYPE public.gender_enum AS ENUM ('male', 'female', 'other');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Relationship types between family members
DO $$ BEGIN
    CREATE TYPE public.relationship_type_enum AS ENUM ('marriage', 'biological_child', 'adopted_child');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- System user roles
DO $$ BEGIN
    CREATE TYPE public.user_role_enum AS ENUM ('admin', 'editor', 'member');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ==========================================
-- UTILITY FUNCTIONS
-- ==========================================

-- Function to automatically update 'updated_at' timestamps
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- TABLES (Data Preservation: No DROP TABLE commands)
-- ==========================================

-- PROFILES (Application users linked to Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  role public.user_role_enum DEFAULT 'member' NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- PERSONS (Core entity for family tree)
CREATE TABLE IF NOT EXISTS public.persons (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name TEXT NOT NULL,
  gender public.gender_enum NOT NULL,
  
  -- Date components (allows for partial dates where only year is known)
  birth_year INT,
  birth_month INT,
  birth_day INT,
  death_year INT,
  death_month INT,
  death_day INT,
  death_lunar_year INT,
  death_lunar_month INT,
  death_lunar_day INT,
  
  is_deceased BOOLEAN NOT NULL DEFAULT FALSE,
  is_in_law BOOLEAN NOT NULL DEFAULT FALSE,
  birth_order INT,
  generation INT,
  other_names TEXT,
  avatar_url TEXT,
  note TEXT,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- PERSON_DETAILS_PRIVATE (Sensitive data with restricted RLS)
CREATE TABLE IF NOT EXISTS public.person_details_private (
  person_id UUID REFERENCES public.persons(id) ON DELETE CASCADE PRIMARY KEY,
  phone_number TEXT,
  occupation TEXT,
  current_residence TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RELATIONSHIPS (Links between persons)
CREATE TABLE IF NOT EXISTS public.relationships (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  type public.relationship_type_enum NOT NULL,
  person_a UUID REFERENCES public.persons(id) ON DELETE CASCADE NOT NULL,
  person_b UUID REFERENCES public.persons(id) ON DELETE CASCADE NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Prevent self-relationships
  CONSTRAINT no_self_relationship CHECK (person_a != person_b),
  
  -- Ensure unique relationships between pairs for a specific type
  UNIQUE(person_a, person_b, type)
);

-- CUSTOM_EVENTS (User-created events)
CREATE TABLE IF NOT EXISTS public.custom_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  content TEXT,
  event_date DATE NOT NULL,
  location TEXT,
  created_by UUID REFERENCES public.profiles(id) DEFAULT auth.uid(),
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==========================================
-- INDEXES
-- ==========================================

-- Relationship lookups
CREATE INDEX IF NOT EXISTS idx_relationships_person_a ON public.relationships(person_a);
CREATE INDEX IF NOT EXISTS idx_relationships_person_b ON public.relationships(person_b);
CREATE INDEX IF NOT EXISTS idx_relationships_type ON public.relationships(type);

-- Person filtering and sorting
CREATE INDEX IF NOT EXISTS idx_persons_full_name ON public.persons(full_name);
CREATE INDEX IF NOT EXISTS idx_persons_generation ON public.persons(generation);
CREATE INDEX IF NOT EXISTS idx_persons_gender ON public.persons(gender);
CREATE INDEX IF NOT EXISTS idx_persons_is_deceased ON public.persons(is_deceased);
CREATE INDEX IF NOT EXISTS idx_persons_birth_year ON public.persons(birth_year);

-- Profile lookups
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_is_active ON public.profiles(is_active);

-- Custom events lookups
CREATE INDEX IF NOT EXISTS idx_custom_events_date ON public.custom_events(event_date);
CREATE INDEX IF NOT EXISTS idx_custom_events_created_by ON public.custom_events(created_by);

-- ==========================================
-- RLS POLICIES
-- ==========================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.persons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.person_details_private ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relationships ENABLE ROW LEVEL SECURITY;

-- Helper function to check if user is admin
ALTER TABLE public.custom_events ENABLE ROW LEVEL SECURITY;

-- TRIGGERS
-- ==========================================

-- 1. Updated At Triggers
DROP TRIGGER IF EXISTS tr_profiles_updated_at ON public.profiles;
CREATE TRIGGER tr_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS tr_persons_updated_at ON public.persons;
CREATE TRIGGER tr_persons_updated_at BEFORE UPDATE ON public.persons FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS tr_person_details_private_updated_at ON public.person_details_private;
CREATE TRIGGER tr_person_details_private_updated_at BEFORE UPDATE ON public.person_details_private FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS tr_relationships_updated_at ON public.relationships;
CREATE TRIGGER tr_relationships_updated_at BEFORE UPDATE ON public.relationships FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS tr_custom_events_updated_at ON public.custom_events;
CREATE TRIGGER tr_custom_events_updated_at BEFORE UPDATE ON public.custom_events FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

-- STORAGE POLICIES
-- ==========================================

-- Initialize 'avatars' bucket
INSERT INTO storage.buckets (id, name, public) 
VALUES ('avatars', 'avatars', true) 
ON CONFLICT (id) DO NOTHING;

-- 9. GALLERY MODULE
-- ========================================================

-- Add gallery table
CREATE TABLE IF NOT EXISTS public.gallery_items (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  title text NOT NULL,
  description text,
  image_url text NOT NULL,
  event_date date,
  created_at timestamptz DEFAULT now() NOT NULL,
  created_by uuid REFERENCES auth.users(id)
);

-- Enable RLS
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;

-- 10. STORAGE BUCKETS
-- ========================================================

-- Create storage bucket for gallery
INSERT INTO storage.buckets (id, name, public)
VALUES ('gallery', 'gallery', true)
ON CONFLICT (id) DO NOTHING;

-- ========================================================
-- 11. PERMISSIONS & GRANTS
-- ========================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO anon, authenticated, service_role;

-- Không tự mở khóa hay tự chọn quản trị viên cho dữ liệu đã có.
DO $$
BEGIN
 IF (EXISTS (SELECT FROM auth.users) OR EXISTS (SELECT FROM public.persons))
    AND NOT EXISTS (SELECT FROM public.profiles p JOIN auth.users u ON u.id=p.id
                    WHERE p.role='admin' AND p.is_active) THEN
   RAISE EXCEPTION 'Chưa có quản trị viên hoạt động. Hãy kiểm tra tài khoản trước khi nâng cấp.';
 END IF;
 -- Bản nâng cấp tháng 3 dùng smallint, schema gốc dùng integer.
 IF EXISTS (SELECT FROM pg_attribute WHERE attrelid='public.persons'::regclass
            AND attname IN ('death_lunar_year','death_lunar_month','death_lunar_day')
            AND atttypid='smallint'::regtype AND NOT attisdropped) THEN
   ALTER TABLE public.persons ALTER death_lunar_year TYPE integer,
     ALTER death_lunar_month TYPE integer, ALTER death_lunar_day TYPE integer;
 END IF;
END;
$$;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS person_id uuid REFERENCES public.persons ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_person_unique ON public.profiles(person_id) WHERE person_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.dang_ky(
 user_id uuid PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
 vai text NOT NULL CHECK(vai IN ('con','dau_re')),
 ho_ten text NOT NULL, ten_lien_quan text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.dang_ky ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;

-- Schema cũ cấp ALL, gồm cả TRIGGER và TRUNCATE (ngoài phạm vi RLS).
REVOKE ALL ON public.profiles,public.dang_ky,public.persons,public.relationships,
 public.person_details_private,public.gallery_items,public.custom_events FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.profiles,public.dang_ky TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.persons,public.relationships,
 public.person_details_private,public.gallery_items,public.custom_events TO authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_updated_at() FROM PUBLIC,anon,authenticated,service_role;

-- Giao dịch đổi quyền và đăng ký dùng chung khóa, kể cả khi xóa qua auth.users.
CREATE OR REPLACE FUNCTION public.giu_admin_cuoi() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.role='admin' AND OLD.is_active AND
    (TG_OP='DELETE' OR NEW.role<>'admin' OR NOT NEW.is_active) THEN
   PERFORM pg_advisory_xact_lock(261226);
   IF NOT EXISTS(SELECT FROM public.profiles WHERE id<>OLD.id AND role='admin' AND is_active) THEN
     RAISE EXCEPTION 'Phải giữ ít nhất một quản trị viên đang hoạt động';
   END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tr_giu_admin_cuoi ON public.profiles;
CREATE TRIGGER tr_giu_admin_cuoi BEFORE UPDATE OF role,is_active OR DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.giu_admin_cuoi();

-- Người còn con thì không xóa được, kể cả khi gọi thẳng. Phục hồi gỡ quan hệ trước nên không vướng.
CREATE OR REPLACE FUNCTION public.giu_nguoi_con_con() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF EXISTS(SELECT FROM public.relationships WHERE person_a=OLD.id AND type<>'marriage') THEN
   RAISE EXCEPTION 'Người này còn con trong gia phả nên chưa xóa được';
 END IF;
 RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS tr_giu_nguoi_con_con ON public.persons;
CREATE TRIGGER tr_giu_nguoi_con_con BEFORE DELETE ON public.persons
FOR EACH ROW EXECUTE FUNCTION public.giu_nguoi_con_con();
REVOKE EXECUTE ON FUNCTION public.giu_nguoi_con_con() FROM PUBLIC,anon,authenticated,service_role;

-- Chặn ngay ở kho ảnh: chỉ nhận ảnh thường, tối đa 10 MB. Ảnh đã có không đổi.
UPDATE storage.buckets SET file_size_limit=10485760,
 allowed_mime_types=ARRAY['image/jpeg','image/png','image/webp','image/gif','image/avif','image/heic','image/heif']
 WHERE id IN ('avatars','gallery');

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
 first_user boolean;
 m jsonb := new.raw_user_meta_data;
 v text := left(regexp_replace(m->>'vai','^\s+|\s+$','','g'),120);
 n text := left(regexp_replace(m->>'ho_ten','^\s+|\s+$','','g'),120);
 t text := left(regexp_replace(m->>'ten_lien_quan','^\s+|\s+$','','g'),120);
BEGIN
 PERFORM pg_advisory_xact_lock(261226);
 first_user := NOT EXISTS(SELECT FROM auth.users WHERE id<>new.id);
 INSERT INTO public.profiles(id,role,is_active)
 VALUES(new.id,(CASE WHEN first_user THEN 'admin' ELSE 'member' END)::public.user_role_enum,first_user);
 IF NOT first_user AND v IN ('con','dau_re') AND n<>'' AND t<>''
 AND jsonb_typeof(m->'ho_ten')='string' AND jsonb_typeof(m->'ten_lien_quan')='string' THEN
   INSERT INTO public.dang_ky(user_id,vai,ho_ten,ten_lien_quan) VALUES(new.id,v,n,t);
 END IF;
 RETURN new;
END;
$$;
CREATE OR REPLACE FUNCTION public.handle_first_user_confirmation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(261226);
 IF NOT EXISTS(SELECT FROM auth.users) THEN
   NEW.email_confirmed_at:=now();
   NEW.last_sign_in_at:=now();
 END IF;
 RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM public.profiles WHERE id=auth.uid() AND is_active AND role='admin')
$$;
CREATE OR REPLACE FUNCTION public.is_editor() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM public.profiles WHERE id=auth.uid() AND is_active AND role='editor')
$$;
CREATE OR REPLACE FUNCTION public.is_thanh_vien() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM public.profiles WHERE id=auth.uid() AND is_active)
$$;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);

-- PERSONS POLICIES

DROP POLICY IF EXISTS "Admins can manage persons" ON public.persons;
DROP POLICY IF EXISTS "Admins can insert persons" ON public.persons;
DROP POLICY IF EXISTS "Admins can update persons" ON public.persons;
DROP POLICY IF EXISTS "Admins can delete persons" ON public.persons;

DROP POLICY IF EXISTS "Admins and Editors can insert persons" ON public.persons;
CREATE POLICY "Admins and Editors can insert persons" ON public.persons FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR public.is_editor());
DROP POLICY IF EXISTS "Admins and Editors can update persons" ON public.persons;
CREATE POLICY "Admins and Editors can update persons" ON public.persons FOR UPDATE TO authenticated USING (public.is_admin() OR public.is_editor()) WITH CHECK (public.is_admin() OR public.is_editor());
DROP POLICY IF EXISTS "Admins and Editors can delete persons" ON public.persons;
CREATE POLICY "Admins and Editors can delete persons" ON public.persons FOR DELETE TO authenticated USING (public.is_admin() OR public.is_editor());

-- PERSON_DETAILS_PRIVATE POLICIES
DROP POLICY IF EXISTS "Admins can view private details" ON public.person_details_private;
CREATE POLICY "Admins can view private details" ON public.person_details_private FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can manage private details" ON public.person_details_private;
CREATE POLICY "Admins can manage private details" ON public.person_details_private FOR ALL TO authenticated USING (public.is_admin());

-- RELATIONSHIPS POLICIES

DROP POLICY IF EXISTS "Admins can manage relationships" ON public.relationships;
DROP POLICY IF EXISTS "Admins can insert relationships" ON public.relationships;
DROP POLICY IF EXISTS "Admins can update relationships" ON public.relationships;
DROP POLICY IF EXISTS "Admins can delete relationships" ON public.relationships;

DROP POLICY IF EXISTS "Admins and Editors can insert relationships" ON public.relationships;
CREATE POLICY "Admins and Editors can insert relationships" ON public.relationships FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR public.is_editor());
DROP POLICY IF EXISTS "Admins and Editors can update relationships" ON public.relationships;
CREATE POLICY "Admins and Editors can update relationships" ON public.relationships FOR UPDATE TO authenticated USING (public.is_admin() OR public.is_editor()) WITH CHECK (public.is_admin() OR public.is_editor());
DROP POLICY IF EXISTS "Admins and Editors can delete relationships" ON public.relationships;
CREATE POLICY "Admins and Editors can delete relationships" ON public.relationships FOR DELETE TO authenticated USING (public.is_admin() OR public.is_editor());

CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "Xem đơn" ON public.dang_ky;
CREATE POLICY "Xem đơn" ON public.dang_ky FOR SELECT TO authenticated USING (user_id=auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON public.persons;
CREATE POLICY "Enable read access for authenticated users" ON public.persons FOR SELECT TO authenticated USING (public.is_thanh_vien());
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON public.relationships;
CREATE POLICY "Enable read access for authenticated users" ON public.relationships FOR SELECT TO authenticated USING (public.is_thanh_vien());
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON public.custom_events;
CREATE POLICY "Enable read access for authenticated users" ON public.custom_events FOR SELECT TO authenticated USING (public.is_thanh_vien());
DROP POLICY IF EXISTS "Enable read access for all users" ON public.gallery_items;
CREATE POLICY "Enable read access for all users" ON public.gallery_items FOR SELECT TO authenticated USING (public.is_thanh_vien());
DROP POLICY IF EXISTS "Authenticated users can insert custom events" ON public.custom_events;
CREATE POLICY "Authenticated users can insert custom events" ON public.custom_events FOR INSERT TO authenticated WITH CHECK (public.is_thanh_vien() AND auth.uid()=created_by);
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.gallery_items;
CREATE POLICY "Enable insert for authenticated users only" ON public.gallery_items FOR INSERT TO authenticated WITH CHECK (public.is_thanh_vien() AND auth.uid()=created_by);
DROP POLICY IF EXISTS "Authenticated users can upload" ON storage.objects;
CREATE POLICY "Authenticated users can upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='gallery' AND public.is_thanh_vien());
DROP POLICY IF EXISTS "Users can upload avatars." ON storage.objects;
CREATE POLICY "Users can upload avatars." ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='avatars' AND (public.is_editor() OR public.is_admin() OR EXISTS (
 SELECT FROM public.profiles p WHERE p.id=auth.uid() AND p.is_active AND p.person_id::text=(storage.foldername(name))[1]
 AND name !~ '(^|/)[.]{1,2}(/|$)|%')));
DROP POLICY IF EXISTS "Users can update own custom events" ON public.custom_events;
CREATE POLICY "Users can update own custom events" ON public.custom_events FOR UPDATE TO authenticated USING (public.is_thanh_vien() AND (auth.uid()=created_by OR public.is_admin()));
DROP POLICY IF EXISTS "Enable update for admin and owner" ON public.gallery_items;
CREATE POLICY "Enable update for admin and owner" ON public.gallery_items FOR UPDATE TO authenticated USING (public.is_thanh_vien() AND (auth.uid()=created_by OR public.is_admin()));
DROP POLICY IF EXISTS "Admin and owner can update" ON storage.objects;
CREATE POLICY "Admin and owner can update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id='gallery' AND public.is_thanh_vien() AND (owner=auth.uid() OR public.is_admin()));
DROP POLICY IF EXISTS "Users can update avatars." ON storage.objects;
CREATE POLICY "Users can update avatars." ON storage.objects FOR UPDATE TO authenticated USING (bucket_id='avatars' AND (public.is_editor() OR public.is_admin() OR EXISTS (
 SELECT FROM public.profiles p WHERE p.id=auth.uid() AND p.is_active AND p.person_id::text=(storage.foldername(name))[1]
 AND name !~ '(^|/)[.]{1,2}(/|$)|%')));
DROP POLICY IF EXISTS "Users can delete own custom events" ON public.custom_events;
CREATE POLICY "Users can delete own custom events" ON public.custom_events FOR DELETE TO authenticated USING (public.is_thanh_vien() AND (auth.uid()=created_by OR public.is_admin()));
DROP POLICY IF EXISTS "Enable delete for admin and owner" ON public.gallery_items;
CREATE POLICY "Enable delete for admin and owner" ON public.gallery_items FOR DELETE TO authenticated USING (public.is_thanh_vien() AND (auth.uid()=created_by OR public.is_admin()));
DROP POLICY IF EXISTS "Admin and owner can delete" ON storage.objects;
CREATE POLICY "Admin and owner can delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='gallery' AND public.is_thanh_vien() AND (owner=auth.uid() OR public.is_admin()));
DROP POLICY IF EXISTS "Users can delete avatars." ON storage.objects;
CREATE POLICY "Users can delete avatars." ON storage.objects FOR DELETE TO authenticated USING (bucket_id='avatars' AND (public.is_editor() OR public.is_admin() OR EXISTS (
 SELECT FROM public.profiles p WHERE p.id=auth.uid() AND p.is_active AND p.person_id::text=(storage.foldername(name))[1]
 AND name !~ '(^|/)[.]{1,2}(/|$)|%')));
DROP POLICY IF EXISTS "Public Access" ON storage.objects;
CREATE POLICY "Public Access" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='gallery' AND public.is_thanh_vien());
DROP POLICY IF EXISTS "Avatar images are publicly accessible." ON storage.objects;
CREATE POLICY "Avatar images are publicly accessible." ON storage.objects FOR SELECT TO authenticated USING (bucket_id='avatars' AND public.is_thanh_vien());
-- Custom type for get_admin_users
DROP FUNCTION IF EXISTS public.get_admin_users();
DROP TYPE IF EXISTS public.admin_user_data;
CREATE TYPE public.admin_user_data AS (
    id uuid,
    email text,
    role public.user_role_enum,
    created_at timestamptz,
    is_active boolean, person_id uuid, vai text, ho_ten text, ten_lien_quan text
);

-- 1. Get List of Users for Admin
CREATE OR REPLACE FUNCTION public.get_admin_users()
RETURNS SETOF public.admin_user_data
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(261226);
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Không có quyền.';
    END IF;

    RETURN QUERY
    SELECT au.id, au.email::text, p.role, au.created_at, p.is_active,p.person_id,d.vai,d.ho_ten,d.ten_lien_quan
    FROM auth.users au
    LEFT JOIN public.profiles p ON au.id = p.id
    LEFT JOIN public.dang_ky d ON d.user_id=au.id
    ORDER BY au.created_at DESC;
END;
$$;

-- 2. Update User Role
CREATE OR REPLACE FUNCTION public.set_user_role(target_user_id uuid, new_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(261226);
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Không có quyền.';
    END IF;

    IF auth.uid()=target_user_id AND new_role <> 'admin' THEN RAISE EXCEPTION 'Không thể tự hạ quyền hoặc tự khóa'; END IF;
    IF EXISTS(SELECT FROM public.dang_ky WHERE user_id=target_user_id) THEN RAISE EXCEPTION 'Cần duyệt đăng ký trước'; END IF;
    UPDATE public.profiles
    SET role = new_role::public.user_role_enum
    WHERE id = target_user_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Không còn hồ sơ tài khoản.'; END IF;
END;
$$;

-- 3. Delete User Account
CREATE OR REPLACE FUNCTION public.delete_user(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(261226);
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Không có quyền.';
    END IF;

    IF auth.uid() = target_user_id THEN
        RAISE EXCEPTION 'Không thể tự xóa.';
    END IF;

    DELETE FROM auth.users WHERE id = target_user_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Không còn tài khoản.'; END IF;
END;
$$;

-- 4. Admin Create New User
-- IMPORTANT: All token/string columns MUST be set to '' (empty string), NOT NULL.
-- Supabase Auth's Go scanner crashes with "converting NULL to string is unsupported"
-- if any of these fields are NULL.
CREATE OR REPLACE FUNCTION public.admin_create_user(
  new_email text,
  new_password text,
  new_role text,
  new_active boolean
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = pg_catalog
AS $function$
DECLARE
    new_id uuid;
BEGIN
    PERFORM pg_advisory_xact_lock(261226);
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Không có quyền.';
    END IF;

    new_id := gen_random_uuid();

    INSERT INTO auth.users (
        id, instance_id, aud, role, email, encrypted_password,
        email_confirmed_at,         -- Auto-verify: skip email confirmation
        confirmation_token,         -- Must be '' not NULL (Supabase Auth Go scanner)
        recovery_token,             -- Must be '' not NULL
        email_change_token_new,     -- Must be '' not NULL
        email_change_token_current, -- Must be '' not NULL
        reauthentication_token,     -- Must be '' not NULL
        email_change,               -- Must be '' not NULL
        phone_change,               -- Must be '' not NULL
        phone_change_token,         -- Must be '' not NULL
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    )
    VALUES (
        new_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        new_email, extensions.crypt(new_password, extensions.gen_salt('bf')),
        now(),
        '', '', '', '', '', '', '', '',
        '{"provider":"email","providers":["email"]}', '{}', now(), now()
    );

    INSERT INTO public.profiles (id, role, is_active, created_at, updated_at)
    VALUES (new_id, new_role::public.user_role_enum, new_active, now(), now())
    ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, is_active = EXCLUDED.is_active;

    RETURN new_id;
END;
$function$;

-- 5. Set User Active Status (Approve/Block)
CREATE OR REPLACE FUNCTION public.set_user_active_status(target_user_id uuid, new_status boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(261226);
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Không có quyền.';
    END IF;

    IF auth.uid()=target_user_id AND NOT new_status THEN RAISE EXCEPTION 'Không thể tự hạ quyền hoặc tự khóa'; END IF;
    IF EXISTS(SELECT FROM public.dang_ky WHERE user_id=target_user_id) THEN RAISE EXCEPTION 'Cần duyệt đăng ký trước'; END IF;
    UPDATE public.profiles
    SET is_active = new_status
    WHERE id = target_user_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Không còn hồ sơ tài khoản.'; END IF;
END;
$$;

-- ========================================================

CREATE OR REPLACE FUNCTION public.gia_pha_cong_khai() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object(
 'persons',coalesce((SELECT jsonb_agg(jsonb_build_object(
 'id',id,'full_name',full_name,'gender',gender,'birth_order',birth_order,'generation',generation,'is_in_law',is_in_law,
 'is_deceased',is_deceased OR num_nonnulls(nullif(death_day,0),nullif(death_month,0),nullif(death_year,0),
   nullif(death_lunar_day,0),nullif(death_lunar_month,0),nullif(death_lunar_year,0))>0,
 'note',coalesce('Người đứng đầu Chi '||substring(note from '(?i)Người đứng đầu Chi\s*([0-9]{1,2})(?![0-9])'),
 'Chi '||substring(note from '(?i)(?:\mChi\s*(?:thứ\s*)?|Người đứng đầu\s*Chi\s*)(?:[:#]\s*)?([0-9]{1,2})(?![0-9])'))
 )) FROM public.persons),'[]'),
 'relationships',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'type',CASE WHEN type='adopted_child' THEN 'biological_child' ELSE type END,'person_a',person_a,'person_b',person_b)) FROM public.relationships),'[]'))
$$;

CREATE OR REPLACE FUNCTION public.duyet_dang_ky(target_user_id uuid,target_person_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(261226);
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Không có quyền'; END IF;
 PERFORM FROM public.profiles WHERE id=target_user_id AND NOT is_active AND person_id IS NULL FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT FROM public.dang_ky WHERE user_id=target_user_id) THEN RAISE EXCEPTION 'Tài khoản không còn chờ'; END IF;
 IF NOT EXISTS(SELECT FROM public.persons WHERE id=target_person_id) THEN RAISE EXCEPTION 'Không có người này'; END IF;
 UPDATE public.profiles SET person_id=target_person_id,is_active=true WHERE id=target_user_id;
 DELETE FROM public.dang_ky WHERE user_id=target_user_id;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Người này đã có tài khoản';
END;
$$;

CREATE OR REPLACE FUNCTION public.them_va_duyet(target_user_id uuid,lien_quan_id uuid,gioi_tinh text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d public.dang_ky; gen int; pid uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(261226);
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Không có quyền'; END IF;
 SELECT * INTO d FROM public.dang_ky WHERE user_id=target_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tài khoản không còn chờ'; END IF;
 SELECT generation INTO gen FROM public.persons WHERE id=lien_quan_id AND (d.vai='dau_re' OR gender='male') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Sai người liên quan'; END IF;
 INSERT INTO public.persons(full_name,gender,generation,is_in_law)
 VALUES(d.ho_ten,gioi_tinh::public.gender_enum,gen+CASE WHEN d.vai='con' THEN 1 ELSE 0 END,d.vai='dau_re') RETURNING id INTO pid;
 INSERT INTO public.relationships(person_a,person_b,type) VALUES(lien_quan_id,pid,
 (CASE WHEN d.vai='con' THEN 'biological_child' ELSE 'marriage' END)::public.relationship_type_enum);
 PERFORM public.duyet_dang_ky(target_user_id,pid);
END;
$$;

CREATE OR REPLACE FUNCTION public.ho_so_cua_toi() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT to_jsonb(p)||jsonb_build_object('phone_number',d.phone_number,'occupation',d.occupation,'current_residence',d.current_residence)
 FROM public.profiles u JOIN public.persons p ON u.person_id=p.id LEFT JOIN public.person_details_private d ON d.person_id=p.id
 WHERE u.id=auth.uid() AND u.is_active
$$;
CREATE OR REPLACE FUNCTION public.sua_ho_so_cua_toi(payload jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pid uuid; p public.persons; d public.person_details_private;
BEGIN
 SELECT person_id INTO pid FROM public.profiles WHERE id=auth.uid() AND is_active FOR UPDATE;
 IF pid IS NULL THEN RAISE EXCEPTION 'Chưa gắn hồ sơ'; END IF;
 IF jsonb_typeof(payload) IS DISTINCT FROM 'object' OR payload - ARRAY['birth_day','birth_month','birth_year','other_names','phone_number','occupation','current_residence','avatar_url'] <> '{}'::jsonb THEN RAISE EXCEPTION 'Trường không được sửa'; END IF;
 SELECT * INTO p FROM public.persons WHERE id=pid FOR UPDATE;
 p:=jsonb_populate_record(p,payload);
 IF p.birth_year NOT BETWEEN 1 AND 9999 THEN RAISE EXCEPTION 'Sai năm sinh'; END IF;
 IF EXISTS(SELECT FROM jsonb_each(payload) e WHERE e.value <> 'null'::jsonb AND
    CASE WHEN e.key IN ('birth_day','birth_month','birth_year') THEN jsonb_typeof(e.value)<>'number'
    ELSE jsonb_typeof(e.value)<>'string' END) THEN RAISE EXCEPTION 'Sai kiểu dữ liệu'; END IF;
 PERFORM make_date(coalesce(p.birth_year,2000),coalesce(p.birth_month,1),coalesce(p.birth_day,1));
 IF payload ? 'avatar_url' AND p.avatar_url IS NOT NULL AND
 (split_part(p.avatar_url,'/storage/v1/',1)||'/auth/v1' IS DISTINCT FROM
    (current_setting('request.jwt.claims',true)::jsonb->>'iss')
 OR p.avatar_url !~ ('^https?://[a-zA-Z0-9.:-]+/storage/v1/object/public/avatars/'||pid||'/[a-zA-Z0-9_-]+[.][a-zA-Z0-9]+$')
 OR NOT EXISTS(SELECT FROM storage.objects WHERE bucket_id='avatars' AND name=pid::text||'/'||substring(p.avatar_url from '[^/]+$'))) THEN RAISE EXCEPTION 'Ảnh sai thư mục'; END IF;
 UPDATE public.persons SET birth_day=p.birth_day,birth_month=p.birth_month,birth_year=p.birth_year,other_names=p.other_names,avatar_url=p.avatar_url WHERE id=pid;
 SELECT * INTO d FROM public.person_details_private WHERE person_id=pid FOR UPDATE;
 d:=jsonb_populate_record(d,payload);
 INSERT INTO public.person_details_private(person_id,phone_number,occupation,current_residence) VALUES(pid,d.phone_number,d.occupation,d.current_residence)
 ON CONFLICT(person_id) DO UPDATE SET phone_number=excluded.phone_number,occupation=excluded.occupation,current_residence=excluded.current_residence;
EXCEPTION WHEN datetime_field_overflow OR invalid_text_representation THEN RAISE EXCEPTION 'Ngày sinh không hợp lệ';
END;
$$;
CREATE OR REPLACE FUNCTION public.import_gia_pha(payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  people public.persons[];
  links public.relationships[];
  details public.person_details_private[];
  events public.custom_events[];
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Chỉ quản trị viên đang hoạt động được phục hồi' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(payload->'persons') IS DISTINCT FROM 'array'
     OR jsonb_typeof(payload->'relationships') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Thiếu danh sách người hoặc quan hệ';
  END IF;

  -- Ép kiểu cả bốn danh sách trước khi thay dữ liệu, kể cả ngày và mã UUID.
  people := ARRAY(SELECT p FROM jsonb_populate_recordset(NULL::public.persons, payload->'persons') p);
  links := ARRAY(SELECT r FROM jsonb_populate_recordset(NULL::public.relationships, payload->'relationships') r);
  details := ARRAY(SELECT d FROM jsonb_populate_recordset(NULL::public.person_details_private, payload->'person_details_private') d);
  events := ARRAY(SELECT e FROM jsonb_populate_recordset(NULL::public.custom_events, payload->'custom_events') e);

  IF cardinality(people) = 0 OR cardinality(people) <> (SELECT count(DISTINCT id) FROM unnest(people))
     OR EXISTS (SELECT FROM unnest(people) WHERE gender IS NULL OR coalesce(full_name,'') !~ '[^[:space:]]') THEN
    RAISE EXCEPTION 'Danh sách người trống, trùng mã hoặc thiếu thông tin';
  END IF;
  IF EXISTS (SELECT FROM unnest(links) r
             LEFT JOIN unnest(people) a ON a.id = r.person_a
             LEFT JOIN unnest(people) b ON b.id = r.person_b
             WHERE a.id IS NULL OR b.id IS NULL OR a.id = b.id OR r.type IS NULL)
     OR EXISTS (SELECT FROM unnest(links) GROUP BY person_a, person_b, type HAVING count(*) > 1)
     OR EXISTS (SELECT FROM unnest(links) WHERE id IS NOT NULL GROUP BY id HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Quan hệ sai hoặc trùng';
  END IF;
  IF cardinality(details) <> (SELECT count(DISTINCT person_id) FROM unnest(details))
     OR EXISTS (SELECT FROM unnest(details) d LEFT JOIN unnest(people) p ON p.id = d.person_id WHERE p.id IS NULL) THEN
    RAISE EXCEPTION 'Thông tin riêng trùng hoặc thiếu người';
  END IF;
  IF cardinality(events) <> (SELECT count(DISTINCT id) FROM unnest(events))
     OR EXISTS (SELECT FROM unnest(events) WHERE event_date IS NULL OR coalesce(name,'') !~ '[^[:space:]]') THEN
    RAISE EXCEPTION 'Việc họ trùng mã hoặc thiếu thông tin';
  END IF;

  -- Chặn ghi xen kẽ. Mọi lỗi thoát khỏi hàm để giao dịch RPC tự hoàn tác.
  LOCK TABLE public.persons, public.relationships, public.person_details_private,
             public.custom_events IN SHARE ROW EXCLUSIVE MODE;
  DELETE FROM public.relationships WHERE true;
  DELETE FROM public.person_details_private WHERE true;
  DELETE FROM public.custom_events WHERE true;
  -- Giữ liên kết tài khoản khi thay dữ liệu của cùng một người.
  DELETE FROM public.persons p WHERE NOT EXISTS (SELECT FROM unnest(people) x WHERE x.id=p.id);

  INSERT INTO public.persons (id, full_name, gender, birth_year, birth_month, birth_day,
    death_year, death_month, death_day, death_lunar_year, death_lunar_month, death_lunar_day,
    is_deceased, is_in_law, birth_order, generation, other_names, avatar_url, note)
  SELECT id, full_name, gender, birth_year, birth_month, birth_day,
    death_year, death_month, death_day, death_lunar_year, death_lunar_month, death_lunar_day,
    coalesce(is_deceased,false), coalesce(is_in_law,false), birth_order, generation, other_names, avatar_url, note
  FROM unnest(people) WHERE true
  ON CONFLICT(id) DO UPDATE SET
    full_name=excluded.full_name,
    gender=excluded.gender,
    birth_year=excluded.birth_year,
    birth_month=excluded.birth_month,
    birth_day=excluded.birth_day,
    death_year=excluded.death_year,
    death_month=excluded.death_month,
    death_day=excluded.death_day,
    death_lunar_year=excluded.death_lunar_year,
    death_lunar_month=excluded.death_lunar_month,
    death_lunar_day=excluded.death_lunar_day,
    is_deceased=excluded.is_deceased,
    is_in_law=excluded.is_in_law,
    birth_order=excluded.birth_order,
    generation=excluded.generation,
    other_names=excluded.other_names,
    avatar_url=excluded.avatar_url,
    note=excluded.note;
  INSERT INTO public.relationships (type, person_a, person_b, note)
    SELECT type, person_a, person_b, note FROM unnest(links);
  INSERT INTO public.person_details_private (person_id, phone_number, occupation, current_residence)
    SELECT person_id, phone_number, occupation, current_residence FROM unnest(details);
  -- created_by mặc định là auth.uid() theo chính sách thêm việc họ.
  INSERT INTO public.custom_events (id, name, content, event_date, location)
    SELECT id, name, content, event_date, location FROM unnest(events);

  RETURN jsonb_build_object('persons', cardinality(people), 'relationships', cardinality(links),
    'person_details_private', cardinality(details), 'custom_events', cardinality(events));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.giu_admin_cuoi() FROM PUBLIC,anon,authenticated,service_role;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC,anon,authenticated,service_role;
REVOKE EXECUTE ON FUNCTION public.handle_first_user_confirmation() FROM PUBLIC,anon,authenticated,service_role;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.is_editor() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.is_editor() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.is_thanh_vien() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.is_thanh_vien() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_admin_users() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_users() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_create_user(text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_create_user(text,text,text,boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_user(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.delete_user(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.set_user_role(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_user_role(uuid,text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.set_user_active_status(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_user_active_status(uuid,boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.duyet_dang_ky(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.duyet_dang_ky(uuid,uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.them_va_duyet(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.them_va_duyet(uuid,uuid,text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.ho_so_cua_toi() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ho_so_cua_toi() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.sua_ho_so_cua_toi(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.sua_ho_so_cua_toi(jsonb) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.gia_pha_cong_khai() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.gia_pha_cong_khai() TO authenticated,anon;
REVOKE EXECUTE ON FUNCTION public.import_gia_pha(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.import_gia_pha(jsonb) TO authenticated;
-- Trigger for profile creation
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- Trigger for auto-confirmation
DROP TRIGGER IF EXISTS on_auth_user_created_confirm ON auth.users;
CREATE TRIGGER on_auth_user_created_confirm
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_first_user_confirmation();

-- ==========================================
NOTIFY pgrst, 'reload schema';
COMMIT;
