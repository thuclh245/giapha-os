-- Chạy toàn tệp trong Supabase SQL Editor sau khi tạo các bảng và RLS.
-- Hoàn lại bằng DROP FUNCTION public.import_gia_pha(jsonb);
-- Gỡ hàm không hoàn lại dữ liệu. Hãy giữ bản sao lưu trước khi phục hồi.
BEGIN;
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
  IF NOT EXISTS (SELECT 1 FROM public.profiles
                 WHERE id = auth.uid() AND role = 'admin' AND is_active) THEN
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
  DELETE FROM public.persons WHERE true;

  INSERT INTO public.persons (id, full_name, gender, birth_year, birth_month, birth_day,
    death_year, death_month, death_day, death_lunar_year, death_lunar_month, death_lunar_day,
    is_deceased, is_in_law, birth_order, generation, other_names, avatar_url, note)
  SELECT id, full_name, gender, birth_year, birth_month, birth_day,
    death_year, death_month, death_day, death_lunar_year, death_lunar_month, death_lunar_day,
    coalesce(is_deceased,false), coalesce(is_in_law,false), birth_order, generation, other_names, avatar_url, note
  FROM unnest(people);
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
REVOKE ALL ON FUNCTION public.import_gia_pha(jsonb) FROM PUBLIC, anon, service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.import_gia_pha(jsonb) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
