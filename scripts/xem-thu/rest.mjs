import { row } from "./du-lieu.mjs";

export function check(
  condition,
  message = "Không có quyền",
  status = 403,
  code = "42501",
) {
  if (!condition) throw Object.assign(new Error(message), { status, code });
}

// Dấu phẩy trong in.(...) và trong các cột nhúng không tách mệnh đề.
function split(value) {
  const result = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "(") depth++;
    if (value[i] === ")") depth--;
    if (value[i] === "," && !depth) {
      result.push(value.slice(start, i));
      start = i + 1;
    }
  }
  result.push(value.slice(start));
  return result;
}
function matches(record, key, expr) {
  if (key === "or")
    return split(expr.slice(1, -1)).some((term) => {
      const dot = term.indexOf(".");
      return matches(record, term.slice(0, dot), term.slice(dot + 1));
    });
  const value = record[key],
    dot = expr.indexOf("."),
    arg = expr.slice(dot + 1);
  switch (expr.slice(0, dot)) {
    case "eq":
      return value != null && String(value) === arg;
    case "neq":
      return value != null && String(value) !== arg;
    case "is":
      return String(value) === arg;
    case "in":
      return arg.slice(1, -1).split(",").includes(String(value));
    case "ilike":
      return String(value)
        .toLowerCase()
        .includes(arg.replace(/^%|%$/g, "").toLowerCase());
    default:
      check(false, "Bộ lọc không hỗ trợ", 400, "PGRST100");
  }
}
function project(db, r, select) {
  const result = {};
  for (const field of split(select)) {
    if (field === "*") {
      Object.assign(result, r);
      continue;
    }
    const embed = field.match(/^(\w+):persons!(person_[ab])\((.*)\)$/);
    if (embed) {
      const [, alias, key, cols] = embed;
      const person = db.persons.find((p) => p.id === r[key]);
      result[alias] = person ? project(db, person, cols) : null;
    } else result[field] = r[field];
  }
  return result;
}
function compare(order) {
  return (a, b) => {
    for (const clause of order.split(",")) {
      const [key, direction, nulls] = clause.split(".");
      const x = a[key],
        y = b[key],
        desc = direction === "desc";
      if (x === y) continue;
      if (x == null || y == null)
        return (
          (x == null ? -1 : 1) *
          ((nulls ? nulls === "nullsfirst" : desc) ? 1 : -1)
        );
      return (x < y ? -1 : 1) * (desc ? -1 : 1);
    }
    return 0;
  };
}

function validate(db, table, rows, pk) {
  const unique = new Set();
  const people = new Set(db.persons.map((p) => p.id));
  for (const r of rows) {
    check(r[pk] && !unique.has(r[pk]), "Trùng mã", 409, "23505");
    unique.add(r[pk]);
    if (table === "persons")
      check(
        r.full_name != null && ["male", "female", "other"].includes(r.gender),
        "Thiếu tên hoặc sai giới tính",
        400,
        "23502",
      );
    if (table === "person_details_private")
      check(people.has(r.person_id), "Không có người này", 409, "23503");
    if (table === "relationships") {
      const pair = [r.person_a, r.person_b, r.type].join("/");
      check(
        people.has(r.person_a) && people.has(r.person_b),
        "Thiếu người",
        409,
        "23503",
      );
      check(r.person_a !== r.person_b, "Không thể tự liên kết", 400, "23514");
      check(!unique.has(pair), "Trùng quan hệ", 409, "23505");
      unique.add(pair);
    }
  }
}
export function rest(db, table, profile, { method, headers }, query, body) {
  check(Object.hasOwn(db, table), "Không có bảng", 404, "PGRST205");
  const admin = profile?.is_active && profile.role === "admin",
    uid = profile?.id;
  const read = method === "GET" || method === "HEAD";
  const prefer = headers.get("prefer") || "";
  const privateTable = table === "person_details_private";
  const owned = ["custom_events", "gallery_items"].includes(table);
  const pk = privateTable ? "person_id" : "id";
  const rows = db[table];
  const filters = [...query].filter(
    ([k]) =>
      ![
        "select",
        "order",
        "offset",
        "limit",
        "columns",
        "on_conflict",
      ].includes(k),
  );
  let data = rows
    .filter((r) => {
      if (table === "profiles") return admin || r.id === uid;
      if (table === "dang_ky") return admin || r.user_id === uid;
      if (!profile?.is_active) return false;
      if (privateTable && !admin) return false;
      if (!read && owned && !admin && r.created_by !== uid) return false;
      return true;
    })
    .filter((r) => filters.every(([key, expr]) => matches(r, key, expr)));
  if (!read) {
    check(
      profile?.is_active &&
        table !== "dang_ky" &&
        table !== "profiles" &&
        (admin || owned || (!privateTable && profile.role === "editor")),
    );
    const selected = new Set(data);
    let next;
    if (method === "POST") {
      next = rows.slice();
      data = []
        .concat(body)
        .map((fields) => {
          if (
            table === "relationships" &&
            prefer.includes("resolution=ignore-duplicates") &&
            query.get("on_conflict") === "person_a,person_b,type" &&
            next.some(
              (r) =>
                r.person_a === fields.person_a &&
                r.person_b === fields.person_b &&
                r.type === fields.type,
            )
          )
            return null;
          const i = next.findIndex((r) => r[pk] === fields[pk]);
          if (i >= 0 && prefer.includes("resolution=merge-duplicates")) {
            check(
              !owned ||
                admin ||
                (next[i].created_by === uid &&
                  (!("created_by" in fields) || fields.created_by === uid)),
            );
            return (next[i] = {
              ...next[i],
              ...fields,
              updated_at: new Date().toISOString(),
            });
          }
          const item = row(table, {
            ...(table === "custom_events" ? { created_by: uid } : {}),
            ...fields,
          });
          check(!owned || item.created_by === uid);
          next.push(item);
          return item;
        })
        .filter(Boolean);
    } else if (method === "PATCH") {
      check(
        !owned || admin || !("created_by" in body) || body.created_by === uid,
      );
      next = rows.map((r) =>
        selected.has(r)
          ? {
              ...r,
              ...body,
              ...(table === "gallery_items"
                ? {}
                : { updated_at: new Date().toISOString() }),
            }
          : r,
      );
      data = next.filter((_, i) => selected.has(rows[i]));
    } else {
      check(method === "DELETE");
      next = rows.filter((r) => !selected.has(r));
      if (table === "persons") {
        const removed = new Set(data.map((r) => r.id));
        for (const u of db.profiles)
          if (removed.has(u.person_id)) u.person_id = null;
        db.relationships = db.relationships.filter(
          (r) => !removed.has(r.person_a) && !removed.has(r.person_b),
        );
        db.person_details_private = db.person_details_private.filter(
          (r) => !removed.has(r.person_id),
        );
      }
    }
    validate(db, table, next, pk);
    db[table] = next;
  }
  const count = data.length,
    offset = Number(query.get("offset"));
  if (query.has("order")) data.sort(compare(query.get("order")));
  data = data.slice(offset, offset + Number(query.get("limit") ?? count));
  const range = data.length ? offset + "-" + (offset + data.length - 1) : "*";
  const options = {
    headers: {
      "Content-Range": range + "/" + (prefer.includes("count=") ? count : "*"),
    },
  };
  if (method === "HEAD" || (!read && !prefer.includes("return=representation")))
    return new Response(null, {
      ...options,
      status: read ? 200 : method === "POST" ? 201 : 204,
    });
  const single = headers.get("accept")?.includes("vnd.pgrst.object");
  check(!single || data.length === 1, "Cần đúng một dòng", 406, "PGRST116");
  if (!profile?.is_active) check(!query.get("select")?.includes("persons!"));
  const output = data.map((r) => project(db, r, query.get("select") || "*"));
  return Response.json(single ? output[0] : output, options);
}

// Chỉ thay dữ liệu chung sau khi đã dựng và kiểm tra xong cả bốn bảng.
export function importGiaPha(db, profile, payload, fault) {
  check(fault !== "missing", "Thiếu import_gia_pha", 404, "PGRST202");
  check(profile?.role === "admin" && profile.is_active);
  check(
    Array.isArray(payload?.persons) && payload.persons.length,
    "Tệp trống",
    400,
  );
  const next = {};
  const counts = {};
  for (const table of [
    "persons",
    "relationships",
    "person_details_private",
    "custom_events",
  ]) {
    const items =
      payload[table] === undefined &&
      !["persons", "relationships"].includes(table)
        ? []
        : payload[table];
    check(Array.isArray(items), "Thiếu danh sách", 400);
    const pk = table === "person_details_private" ? "person_id" : "id";
    next[table] = items.map((item) => {
      if (table !== "relationships") check(item[pk], "Thiếu mã", 400);
      if (table === "persons") check(item.full_name?.trim(), "Thiếu tên", 400);
      if (table === "relationships")
        check(
          ["marriage", "biological_child", "adopted_child"].includes(item.type),
          "Sai loại",
          400,
        );
      if (table === "custom_events") {
        check(
          item.name?.trim() && Number.isFinite(Date.parse(item.event_date)),
          "Sai việc họ",
          400,
        );
        return row(table, { ...item, created_by: profile.id });
      }
      return row(table, item);
    });
    validate(next, table, next[table], pk);
    counts[table] = items.length;
    if (table === "relationships")
      check(fault !== "midway", "Dừng thử giữa giao dịch", 500, "P0001");
  }
  Object.assign(db, next);
  for (const u of db.profiles)
    if (!db.persons.some((r) => r.id === u.person_id)) u.person_id = null;
  return Response.json(counts);
}
