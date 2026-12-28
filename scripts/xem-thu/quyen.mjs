import { row } from "./du-lieu.mjs";
import { check } from "./rest.mjs";

function chi(note) {
  const head = note?.match(/Người đứng đầu Chi\s*(\d{1,2})(?!\d)/i);
  const branch = note?.match(
    /(?:\bChi\s*(?:thứ\s*)?|Người đứng đầu\s*Chi\s*)(?:[:#]\s*)?(\d{1,2})(?!\d)/i,
  );
  return head
    ? "Người đứng đầu Chi " + head[1]
    : branch
      ? "Chi " + branch[1]
      : null;
}
export function publicTree(db) {
  return {
    persons: db.persons.map(
      ({
        id,
        full_name,
        gender,
        birth_order,
        generation,
        is_in_law,
        note,
        is_deceased,
        ...dates
      }) => ({
        id,
        full_name,
        gender,
        birth_order,
        generation,
        is_in_law,
        note: chi(note),
        is_deceased:
          !!is_deceased ||
          Object.entries(dates).some(
            ([k, v]) =>
              /^death_(lunar_)?(day|month|year)$/.test(k) && v != null,
          ),
      }),
    ),
    relationships: db.relationships.map(({ id, type, person_a, person_b }) => ({
      id,
      type: type === "adopted_child" ? "biological_child" : type,
      person_a,
      person_b,
    })),
  };
}
export function register(db, p, m) {
  const clean = (v) =>
    typeof v === "string" ? Array.from(v.trim()).slice(0, 120).join("") : "";
  const vai = clean(m?.vai),
    ho_ten = clean(m?.ho_ten),
    ten_lien_quan = clean(m?.ten_lien_quan);
  if (["con", "dau_re"].includes(vai) && ho_ten && ten_lien_quan)
    db.dang_ky.push({
      user_id: p.id,
      vai,
      ho_ten,
      ten_lien_quan,
      created_at: p.created_at,
    });
}
export function approve(db, target, b, add) {
  const d = db.dang_ky.find((r) => r.user_id === target.id);
  check(d && !target.is_active && !target.person_id, "Tài khoản không còn chờ");
  let id = b.target_person_id;
  if (add) {
    const ref = db.persons.find((r) => r.id === b.lien_quan_id);
    const child = d.vai === "con";
    check(ref && (!child || ref.gender === "male"), "Sai người liên quan");
    check(["male", "female", "other"].includes(b.gioi_tinh), "Sai giới tính");
    const person = row("persons", {
      full_name: d.ho_ten,
      gender: b.gioi_tinh,
      is_in_law: !child,
      generation:
        ref.generation == null ? null : ref.generation + Number(child),
    });
    id = person.id;
    const link = row("relationships", {
      person_a: ref.id,
      person_b: id,
      type: child ? "biological_child" : "marriage",
    });
    db.persons.push(person);
    db.relationships.push(link);
  } else {
    check(
      db.persons.some((r) => r.id === id),
      "Không có người này",
    );
    check(
      !db.profiles.some((r) => r.person_id === id),
      "Người này đã có tài khoản",
    );
  }
  Object.assign(target, { person_id: id, is_active: true });
  db.dang_ky = db.dang_ky.filter((r) => r !== d);
}
export function personal(db, p, b, save, files, origin) {
  const person = db.persons.find((r) => r.id === p.person_id);
  if (!person && !save) return Response.json(null);
  check(person, "Chưa gắn hồ sơ");
  const detail = db.person_details_private.find(
    (r) => r.person_id === person.id,
  );
  const privateKeys = ["occupation", "phone_number", "current_residence"];
  if (!save)
    return Response.json({
      ...person,
      ...Object.fromEntries(privateKeys.map((k) => [k, detail?.[k] ?? null])),
    });
  const x = b.payload;
  const dates = ["birth_day", "birth_month", "birth_year"];
  check(
    x &&
      typeof x === "object" &&
      !Array.isArray(x) &&
      Object.keys(x).every((k) =>
        [...dates, ...privateKeys, "avatar_url", "other_names"].includes(k),
      ),
    "Trường không được sửa",
  );
  check(
    Object.entries(x).every(
      ([k, v]) =>
        v === null ||
        (dates.includes(k) ? Number.isInteger(v) : typeof v === "string"),
    ),
    "Sai kiểu dữ liệu",
  );
  const next = { ...person, ...x };
  const d = next.birth_day ?? 1,
    m = next.birth_month ?? 1,
    y = next.birth_year ?? 2000;
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  check(
    [d, m, y].every(Number.isInteger) &&
      y >= 1 &&
      y <= 9999 &&
      date.getUTCFullYear() === y &&
      date.getUTCMonth() === m - 1 &&
      date.getUTCDate() === d,
    "Ngày sinh không hợp lệ",
  );
  if (x.avatar_url != null) {
    const match = String(x.avatar_url).match(
      /^https?:\/\/[a-zA-Z0-9.:-]+\/storage\/v1\/object\/public\/(avatars\/([\w-]+)\/[\w-]+[.]\w+)$/,
    );
    check(
      match &&
        x.avatar_url.startsWith(origin + "/storage/") &&
        match[2] === person.id &&
        files.has(match[1]),
      "Ảnh sai thư mục",
    );
  }
  const record =
    detail ?? row("person_details_private", { person_id: person.id });
  for (const [key, v] of Object.entries(x))
    (privateKeys.includes(key) ? record : person)[key] = v;
  if (!detail) db.person_details_private.push(record);
  return new Response(null, { status: 204 });
}
