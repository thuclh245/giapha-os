import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const read = (name) =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
export const accounts = read("tai-khoan.json");
const { people, events } = read("mau.json");
const titles = [
  "Ngày cưới",
  "Cả nhà trước hiên nhà gạch",
  "Tát nước vào ruộng",
  "Gói bánh chưng",
  "Áo trắng dưới tán phượng",
  "Sân kho ngày mùa",
  "Họp họ đầu xuân ở từ đường",
  "Mừng thọ bà",
  "Rước đèn đêm Trung thu",
];
const base = "/giao-dien/xem-thu";
export const defaults = {
  persons: {
    birth_year: null,
    birth_month: null,
    birth_day: null,
    death_year: null,
    death_month: null,
    death_day: null,
    death_lunar_year: null,
    death_lunar_month: null,
    death_lunar_day: null,
    is_deceased: false,
    is_in_law: false,
    birth_order: null,
    generation: null,
    other_names: null,
    avatar_url: null,
    note: null,
  },
  relationships: { note: null },
  person_details_private: {
    occupation: null,
    current_residence: null,
    phone_number: null,
  },
  custom_events: { content: null, location: null },
  gallery_items: { description: null, event_date: null },
  profiles: { role: "member", is_active: false },
};
export function row(table, fields) {
  const created_at = new Date().toISOString();
  return {
    ...defaults[table],
    ...(table === "person_details_private" ? {} : { id: randomUUID() }),
    created_at,
    ...(table === "gallery_items" ? {} : { updated_at: created_at }),
    ...fields,
  };
}

// Nạp gia phả thật trong data/ (chỉ đọc tệp). Thêm sửa khi xem thử nằm trong bộ nhớ, tắt là mất.
function seedHo() {
  const ho = read("../../data/giapha-converted.json");
  const them = (table) => (ho[table] ?? []).map((r) => row(table, r));
  return {
    profiles: Object.keys(accounts).map((role) =>
      row("profiles", { role, is_active: true }),
    ),
    persons: them("persons"),
    relationships: them("relationships"),
    person_details_private: them("person_details_private"),
    custom_events: them("custom_events"),
    gallery_items: [],
  };
}

export function seed() {
  if (process.env.XEM_THU === "ho") return seedHo();
  const profiles = Object.keys(accounts).map((role) =>
    row("profiles", { role, is_active: true }),
  );
  const created_by = profiles.find((p) => p.role === "admin").id;
  const ids = new Map(people.map(([key]) => [key, randomUUID()]));
  const spouses = new Map(),
    persons = [],
    relationships = [];
  function link(type, a, b) {
    relationships.push(
      row("relationships", {
        type,
        person_a: ids.get(a),
        person_b: ids.get(b),
      }),
    );
  }
  // Các cột trong mau.json lấy từ ho.js, du-lieu.js và chon.js của bản 2.
  for (const [
    key,
    full_name,
    gender,
    birth_year,
    birth_month,
    birth_day,
    death_year,
    death_lunar_month,
    death_lunar_day,
    other_names,
    pic,
    generation,
    partner,
    parent,
    order,
  ] of people) {
    persons.push(
      row("persons", {
        id: ids.get(key),
        full_name,
        gender,
        birth_year,
        birth_month,
        birth_day,
        death_year,
        death_lunar_month,
        death_lunar_day,
        other_names,
        generation,
        avatar_url: pic ? base + "/chan-dung/" + pic + ".webp" : null,
        is_deceased: death_year !== null,
        is_in_law: !!partner,
        birth_order: partner ? null : order,
      }),
    );
    if (partner) {
      spouses.set(partner, key);
      link("marriage", partner, key);
    } else if (parent) {
      link("biological_child", parent, key);
      if (spouses.has(parent))
        link("biological_child", spouses.get(parent), key);
    }
  }
  const person_details_private = ["minh", "duc", "ha"].map((key, i) =>
    row("person_details_private", {
      person_id: ids.get(key),
      occupation: ["Giáo viên", "Kỹ sư", "Kế toán"][i],
      phone_number: "000000000" + i,
      current_residence: "Hà Nội",
    }),
  );
  const custom_events = events.map((e) =>
    row("custom_events", { ...e, id: randomUUID(), created_by }),
  );
  // Mẫu chỉ ghi thập niên. Ngày cụ thể dùng để xem thử.
  const photoDates = [
    "1956-11-18", "1965-02-02", "1974-06-12",
    "1988-02-15", "1995-05-25", null,
    "2023-01-24", "2024-02-11", "2024-09-17",
  ];
  const gallery_items = titles.map((title, i) =>
    row("gallery_items", {
      title,
      event_date: photoDates[i],
      image_url: base + "/" + (i + 1) + ".webp",
      created_by,
    }),
  );
  return {
    profiles,
    persons,
    relationships,
    person_details_private,
    custom_events,
    gallery_items,
  };
}
