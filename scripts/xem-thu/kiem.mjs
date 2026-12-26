import * as nodeCrypto from "node:crypto";
import assert from "node:assert/strict";
import { compileFunction } from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import { readFileSync, statSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { accounts } from "./du-lieu.mjs";
import { once } from "node:events";
import { createFetch, listen, url, key } from "./may-chu.mjs";

const server = process.argv.includes("--http") ? listen() : null;
if (server) await once(server, "listening");
const fetch = server ? globalThis.fetch : createFetch();
const options = {
  global: { fetch },
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
  // Không mở kênh realtime khi kiểm tra REST trên Node 20.
  realtime: {
    transport:
      globalThis.WebSocket ??
      class {
        constructor() {
          throw new Error("Không dùng realtime");
        }
      },
  },
};
const client = () => createClient(url, key, options);
const admin = client(),
  member = client(),
  guest = client();
const table = (name) => admin.from(name);
async function ok(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}
async function test(name, run) {
  try {
    await run();
    console.log("Đạt • " + name);
  } catch (e) {
    process.exitCode = 1;
    console.error("Hỏng • " + name, e.message, e.stack?.split("\n")[1] || "");
  }
}
await test("CORS, đăng nhập, làm mới và cookie SSR", async () => {
  const response = await fetch(url + "/rest/v1/persons", {
    method: "OPTIONS",
    headers: { origin: "http://127.0.0.1:3100" },
  });
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    "http://127.0.0.1:3100",
  );
  assert.deepEqual(await ok(guest.from("profiles").select("id").limit(1)), []);
  assert(
    (
      await guest.auth.signInWithPassword({
        ...accounts.admin,
        password: "sai",
      })
    ).error,
  );
  await ok(admin.auth.signInWithPassword(accounts.admin));
  await ok(member.auth.signInWithPassword(accounts.member));
  await ok(admin.auth.refreshSession());
  const cookies = new Map();
  const ssr = () =>
    createServerClient(url, key, {
      ...options,
      cookies: {
        getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
        setAll: (entries) =>
          entries.forEach(({ name, value }) => cookies.set(name, value)),
      },
    });
  await ok(ssr().auth.signInWithPassword(accounts.member));
  assert.equal(
    (await ok(ssr().auth.getUser())).user.email,
    accounts.member.email,
  );
});
await test("Đếm, sắp xếp, phân trang, tìm tên, ảnh và ngày sinh", async () => {
  const result = await table("persons").select("*", {
    head: true,
    count: "exact",
  });
  assert.equal(result.count, 39);
  const people = await ok(
    table("persons")
      .select()
      .order("birth_year", { nullsFirst: false })
      .range(0, 38),
  );
  assert.equal(people[0].birth_year, 1868);
  assert.equal(people.filter((p) => p.birth_day).length, 16);
  assert.equal(
    (await ok(table("persons").select("id").is("avatar_url", null))).length,
    8,
  );
  const page = await ok(
    table("persons").select("id").order("birth_year").range(2, 3),
  );
  assert.deepEqual(
    page,
    people.slice(2, 4).map(({ id }) => ({ id })),
  );
  const found = await ok(
    table("persons")
      .select("full_name")
      .ilike("full_name", "%tín%")
      .neq("id", people[2].id)
      .limit(1)
      .single(),
  );
  assert.deepEqual(found, { full_name: "Nguyễn Văn Tín" });
  assert((await table("persons").select().single()).error);
  for (const p of people)
    if (p.avatar_url) assert(statSync("public" + p.avatar_url).size <= 60000);
  const gallery = await ok(
    table("gallery_items")
      .select()
      .order("event_date", { ascending: false, nullsFirst: false }),
  );
  assert.equal(gallery.length, 9);
  for (const item of gallery)
    assert(statSync("public" + item.image_url).size <= 400000);
  assert.equal((await ok(table("custom_events").select())).length, 2);
});
await test("Quan hệ, cột nhúng, or và in", async () => {
  const rels = await ok(
    table("relationships")
      .select(
        "*,person_a_data:persons!person_a(*),person_b_data:persons!person_b(*)",
      )
      .in("type", ["biological_child", "adopted_child"]),
  );
  assert(
    rels.length > 30 &&
      rels.every(
        (r) => r.person_a_data.generation + 1 === r.person_b_data.generation,
      ),
  );
  const ids = rels
    .slice(0, 2)
    .map((r) => r.person_a)
    .join(",");
  const rows = await ok(
    table("relationships")
      .select("*,target:persons!person_b(*)")
      .or("person_a.in.(" + ids + "),person_b.in.(" + ids + ")"),
  );
  assert(rows.length && rows.every((r) => r.target.id === r.person_b));
});
await test("Thêm, sửa, upsert, xóa liên đới và dữ liệu riêng", async () => {
  const fields = { full_name: "Tên <thử>", gender: "other" };
  assert((await member.from("persons").insert(fields)).error);
  const [a, b] = await ok(table("persons").insert([fields, fields]).select());
  await ok(
    table("relationships").insert({
      person_a: a.id,
      person_b: b.id,
      type: "adopted_child",
    }),
  );
  const changed = await ok(
    table("persons")
      .update({ note: "Đã sửa" })
      .eq("id", a.id)
      .select()
      .single(),
  );
  assert.equal(changed.note, "Đã sửa");
  const details = () => table("person_details_private");
  for (const occupation of ["A", "B"])
    await ok(details().upsert({ person_id: a.id, occupation }));
  assert.equal(
    (await ok(details().select().eq("person_id", a.id).single())).occupation,
    "B",
  );
  assert.deepEqual(
    await ok(member.from("person_details_private").select()),
    [],
  );
  await ok(table("persons").delete().in("id", [a.id, b.id]));
  assert.deepEqual(await ok(details().select().eq("person_id", a.id)), []);
  assert.deepEqual(
    await ok(
      table("relationships")
        .select()
        .or("person_a.eq." + a.id + ",person_b.eq." + a.id),
    ),
    [],
  );
});
await test("Quyền của người tạo việc họ và ảnh", async () => {
  const created_by = (await ok(member.auth.getUser())).user.id;
  for (const [name, item] of [
    ["custom_events", { name: "Họp", event_date: "2027-02-01" }],
    ["gallery_items", { title: "Ảnh", image_url: "/test.webp" }],
  ]) {
    const own = () => member.from(name);
    const { id } = await ok(
      own()
        .insert({ ...item, created_by })
        .select()
        .single(),
    );
    assert.deepEqual(await ok(own().delete().neq("id", id).select()), []);
    await ok(own().update({ event_date: "2027-02-02" }).eq("id", id));
    await ok(own().delete().eq("id", id));
  }
});
await test("Đăng ký, đăng xuất và 5 hàm quản trị", async () => {
  const { user } = await ok(
    guest.auth.signUp({
      email: "signup@example.test",
      password: "signup-test",
    }),
  );
  assert((await guest.rpc("get_admin_users")).error);
  await ok(guest.auth.signOut());
  assert((await guest.auth.getUser()).error);
  const target_user_id = await ok(
    admin.rpc("admin_create_user", {
      new_email: "edit@example.test",
      new_password: "editor-test",
      new_role: "member",
      new_active: false,
    }),
  );
  await ok(
    admin.rpc("set_user_active_status", { target_user_id, new_status: true }),
  );
  await ok(admin.rpc("set_user_role", { target_user_id, new_role: "editor" }));
  assert(
    (await ok(admin.rpc("get_admin_users"))).some(
      (p) => p.id === target_user_id && p.role === "editor" && p.is_active,
    ),
  );
  await ok(
    guest.auth.signInWithPassword({
      email: "edit@example.test",
      password: "editor-test",
    }),
  );
  assert.deepEqual(await ok(guest.from("person_details_private").select()), []);
  const { id } = await ok(
    guest
      .from("persons")
      .insert({ full_name: "Thử", gender: "female" })
      .select()
      .single(),
  );
  await ok(guest.from("persons").delete().eq("id", id));
  for (const id of [target_user_id, user.id])
    await ok(admin.rpc("delete_user", { target_user_id: id }));
  assert.equal((await ok(admin.rpc("get_admin_users"))).length, 2);
});
await test("Tải lên, đọc và gỡ ảnh", async () => {
  for (const bucket of ["avatars", "gallery"]) {
    const storage = (bucket === "avatars" ? admin : member).storage.from(
      bucket,
    );
    if (bucket === "avatars")
      assert(
        (await member.storage.from(bucket).upload("cam.webp", new Blob(["x"])))
          .error,
      );
    const path = "anh.webp";
    await ok(
      storage.upload(path, new Blob(["test"], { type: "image/webp" }), {
        upsert: true,
      }),
    );
    const link = storage.getPublicUrl(path).data.publicUrl;
    assert.equal(await (await fetch(link)).text(), "test");
    if (bucket === "avatars") {
      const denied = member.storage.from(bucket);
      assert(
        (await denied.upload(path, new Blob(["x"]), { upsert: true })).error,
      );
      assert((await denied.remove([path])).error);
      assert.equal(await (await fetch(link)).text(), "test");
    }
    await ok(storage.remove([path]));
    assert.equal((await fetch(link)).status, 404);
  }
});

await test("Quyền theo vai, đơn đăng ký, khóa phiên, hồ sơ và dữ liệu công khai", async () => {
  const pending = client(),
    editor = client(),
    locked = client(),
    anon = client();
  const password = nodeCrypto.randomUUID();
  const people = await ok(table("persons").select());
  const mine = await ok(member.rpc("ho_so_cua_toi"));
  assert(mine?.id);
  const other = people.find((p) => p.id !== mine.id && p.gender === "male");
  const target_user_id = (
    await ok(
      pending.auth.signUp({
        email: "cho@example.test",
        password,
        options: {
          data: {
            role: "admin",
            person_id: mine.id,
            is_active: true,
            vai: " con ",
            ho_ten: "  Tên thử  ",
            ten_lien_quan: other.full_name,
          },
        },
      }),
    )
  ).user.id;
  const own = await ok(pending.from("profiles").select().single());
  assert.equal(own.role, "member");
  assert.equal(own.is_active, false);
  assert.equal(own.person_id, null);
  assert.equal(
    (await ok(pending.from("dang_ky").select().single())).ho_ten,
    "Tên thử",
  );
  const ids = [];
  for (const [c, role] of [
    [editor, "editor"],
    [locked, "admin"],
  ]) {
    const email = role + "-test@example.test";
    const id = await ok(
      admin.rpc("admin_create_user", {
        new_email: email,
        new_password: password,
        new_role: role,
        new_active: true,
      }),
    );
    ids.push(id);
    await ok(c.auth.signInWithPassword({ email, password }));
    if (c === locked) {
      assert.equal(await ok(c.rpc("is_admin")), true);
      await ok(
        admin.rpc("set_user_active_status", {
          target_user_id: id,
          new_status: false,
        }),
      );
    }
  }
  const privatePerson = await ok(
    table("persons")
      .insert({
        gender: "female",
        full_name: "Thử",
        note: "Người đứng đầu Chi 3. Con nuôi",
        death_lunar_day: 1,
        other_names: "Bí mật",
      })
      .select()
      .single(),
  );
  await ok(
    table("relationships").insert({
      person_a: other.id,
      person_b: privatePerson.id,
      type: "adopted_child",
      note: "Con nuôi",
    }),
  );
  for (const c of [anon, pending, locked, member, editor, admin]) {
    const active = [admin, editor, member].includes(c);
    const tree = await ok(c.rpc("gia_pha_cong_khai"));
    assert(
      !/nuôi|adopted_child|Bí mật|death_|avatar_url|other_names|birth_(day|month|year)/i.test(
        JSON.stringify(tree),
      ),
    );
    for (const p of tree.persons) {
      assert.deepEqual(
        Object.keys(p).sort(),
        "birth_order full_name gender generation id is_deceased is_in_law note".split(
          " ",
        ),
      );
      assert(p.note === null || /^(Người đứng đầu )?Chi \d+$/.test(p.note));
    }
    for (const r of tree.relationships)
      assert.deepEqual(Object.keys(r).sort(), [
        "id",
        "person_a",
        "person_b",
        "type",
      ]);
    const summary = tree.persons.find((r) => r.id === privatePerson.id);
    assert(summary.is_deceased && summary.note === "Người đứng đầu Chi 3");
    assert(
      tree.relationships.some(
        (r) => r.person_b === summary.id && r.type === "biological_child",
      ),
    );
    if (c !== anon) {
      assert.equal(await ok(c.rpc("is_thanh_vien")), active);
      assert.equal(await ok(c.rpc("is_admin")), c === admin);
      assert.equal(await ok(c.rpc("is_editor")), c === editor);
    }
    for (const name of [
      "persons",
      "relationships",
      "custom_events",
      "gallery_items",
      "person_details_private",
      "profiles",
      "dang_ky",
    ]) {
      const rows = await ok(c.from(name).select());
      if (name === "profiles")
        assert.equal(rows.length, c === admin ? 5 : c === anon ? 0 : 1);
      else if (name === "dang_ky")
        assert.equal(rows.length, c === admin || c === pending ? 1 : 0);
      else if (name === "person_details_private" ? c !== admin : !active)
        assert.deepEqual(rows, []);
      else if (name !== "person_details_private") assert(rows.length);
      if (
        !active ||
        name === "profiles" ||
        name === "dang_ky" ||
        (name === "person_details_private" && c !== admin) ||
        (c === member && ["persons", "relationships"].includes(name))
      )
        assert(
          (await c.from(name).insert({ full_name: "Cấm", gender: "male" }))
            .error,
        );
    }
    if (c !== admin)
      for (const fn of [
        "get_admin_users",
        "admin_create_user",
        "delete_user",
        "set_user_role",
        "set_user_active_status",
        "them_va_duyet",
        "duyet_dang_ky",
        "import_gia_pha",
      ])
        assert(
          (await c.rpc(fn, { target_user_id, target_person_id: other.id }))
            .error,
        );
    if (c !== member) assert(!(await c.rpc("ho_so_cua_toi")).data);
    assert(
      (await c.rpc("sua_ho_so_cua_toi", { payload: { person_id: other.id } }))
        .error,
    );
    if (!active)
      for (const bucket of ["avatars", "gallery"])
        assert(
          (await c.storage.from(bucket).upload("x.jpg", new Blob(["x"]))).error,
        );
  }
  const me = (await ok(admin.auth.getUser())).user.id;
  for (const fn of ["delete_user", "set_user_active_status", "set_user_role"])
    assert(
      (
        await admin.rpc(fn, {
          target_user_id: me,
          new_role: "member",
          new_status: false,
        })
      ).error,
    );
  for (const payload of [
    { id: other.id },
    { full_name: "Đổi" },
    { role: "admin" },
    { birth_month: 2, birth_day: 30 },
    {
      avatar_url:
        url + "/storage/v1/object/public/avatars/" + other.id + "/x.jpg",
    },
  ])
    assert((await member.rpc("sua_ho_so_cua_toi", { payload })).error);
  const storage = member.storage.from("avatars"),
    path = mine.id + "/x.jpg";
  assert((await storage.upload(other.id + "/x.jpg", new Blob(["x"]))).error);
  await ok(storage.upload(path, new Blob(["x"])));
  const avatar_url = storage.getPublicUrl(path).data.publicUrl;
  await ok(storage.update(path, new Blob(["y"])));
  assert((await storage.remove([other.id + "/x.jpg"])).error);
  assert(
    (
      await member.rpc("sua_ho_so_cua_toi", {
        payload: {
          avatar_url: avatar_url.replace(url, "https://example.test"),
        },
      })
    ).error,
  );
  assert(
    (
      await member.rpc("sua_ho_so_cua_toi", {
        payload: { birth_year: 2025, birth_month: 2, birth_day: 29 },
      })
    ).error,
  );
  await ok(
    member.rpc("sua_ho_so_cua_toi", {
      payload: { birth_year: 2024, birth_month: 2, birth_day: 29 },
    }),
  );
  await ok(
    member.rpc("sua_ho_so_cua_toi", {
      payload: { occupation: "Thử", avatar_url },
    }),
  );
  assert.equal((await ok(member.rpc("ho_so_cua_toi"))).avatar_url, avatar_url);
  assert.equal((await ok(member.rpc("ho_so_cua_toi"))).occupation, "Thử");
  await ok(
    member.rpc("sua_ho_so_cua_toi", {
      payload: {
        avatar_url: null,
        occupation: mine.occupation,
        birth_day: mine.birth_day,
        birth_month: mine.birth_month,
        birth_year: mine.birth_year,
      },
    }),
  );
  assert.equal((await ok(member.rpc("ho_so_cua_toi"))).avatar_url, null);
  await ok(storage.remove([path]));
  assert(
    (
      await admin.rpc("duyet_dang_ky", {
        target_user_id,
        target_person_id: mine.id,
      })
    ).error,
  );
  await ok(
    admin.rpc("duyet_dang_ky", { target_user_id, target_person_id: other.id }),
  );
  assert(
    (
      await admin.rpc("duyet_dang_ky", {
        target_user_id,
        target_person_id: privatePerson.id,
      })
    ).error,
  );
  assert.equal((await ok(pending.rpc("ho_so_cua_toi"))).id, other.id);
  assert.deepEqual(await ok(pending.from("dang_ky").select()), []);
  for (const vai of ["con", "dau_re"]) {
    const c = client();
    const user = (
      await ok(
        c.auth.signUp({
          email: vai + "@example.test",
          password,
          options: {
            data: { vai, ho_ten: "Tên", ten_lien_quan: other.full_name },
          },
        }),
      )
    ).user;
    ids.push(user.id);
    await ok(
      admin.rpc("them_va_duyet", {
        target_user_id: user.id,
        lien_quan_id: other.id,
        gioi_tinh: "female",
      }),
    );
    const added = await ok(c.rpc("ho_so_cua_toi"));
    assert.equal(added.generation, other.generation + (vai === "con" ? 1 : 0));
    assert.equal(added.is_in_law, vai === "dau_re");
    assert.equal(
      (
        await ok(
          table("relationships").select().eq("person_b", added.id).single(),
        )
      ).type,
      vai === "con" ? "biological_child" : "marriage",
    );
    await ok(table("persons").delete().eq("id", added.id));
  }
  for (const id of [...ids, target_user_id])
    await ok(admin.rpc("delete_user", { target_user_id: id }));
  await ok(table("persons").delete().eq("id", privatePerson.id));
});
await test("Tên giữ dấu, gợi ý và đường dẫn nội bộ", async () => {
  const { khopDangKy } = loadLocal("utils/khop-dang-ky.ts", {});
  const { tiep } = loadLocal("utils/tiep.ts", {});
  const people = [
    { id: "a", full_name: "Lê Á", gender: "male" },
    { id: "b", full_name: "Đào" },
    { id: "c", full_name: "Dao" },
  ];
  const links = ["b", "c"].map((person_b) => ({
    person_a: "a",
    person_b,
    type: "biological_child",
  }));
  const find = (ho_ten) =>
    khopDangKy(
      { vai: "con", ho_ten, ten_lien_quan: " lê   á " },
      people,
      links,
    );
  assert.equal(find(" ĐÀO ").matches.length, 1);
  assert(find("Dào").loose && find("Dào").matches.length === 2);
  for (const path of [
    "//example.test",
    "/dashboard/../login",
    "/dashboardabc",
    "/dashboard\\evil",
  ])
    assert.equal(tiep(path), "/dashboard");
  assert.equal(tiep("/dashboard/members?id=1"), "/dashboard/members?id=1");
});
await test("Trang công khai chỉ gọi RPC, đủ quan hệ sau phân trang", async () => {
  const dep = {
    react: { cache: (fn) => fn },
    "./deceased": loadLocal("utils/deceased.ts", {}),
    "./nguoi-xem": loadLocal("utils/nguoi-xem.ts", {}),
  };
  for (const profile of [null, { role: "admin", is_active: false }]) {
    const db = {
      rpc: async (fn) => {
        assert.equal(fn, "gia_pha_cong_khai");
        return {
          data: {
            persons: [
              {
                id: "a",
                full_name: "Tên",
                avatar_url: "bí mật",
                birth_year: 2000,
              },
            ],
            relationships: [],
          },
        };
      },
    };
    const app = loadLocal("utils/gia-pha.ts", {
      ...dep,
      "./supabase/queries": {
        getProfile: async () => profile,
        getSupabase: async () => db,
      },
    });
    const tree = await app.giaPha(true);
    assert.equal(tree.canEdit, false);
    assert.equal(tree.persons[0].avatar_url, null);
    assert.equal(tree.persons[0].birth_year, null);
    assert.deepEqual(await app.viecHo(), []);
  }
  const db = client();
  const password = nodeCrypto.randomUUID();
  const { user } = await ok(
    db.auth.signUp({
      email: "sai@example.test",
      password,
      options: {
        data: {
          vai: "con",
          ho_ten: ["x"],
          ten_lien_quan: " ",
          is_active: true,
          role: "admin",
        },
      },
    }),
  );
  assert.deepEqual(await ok(db.from("dang_ky").select()), []);
  assert.equal(await ok(db.rpc("is_thanh_vien")), false);
  await ok(admin.rpc("delete_user", { target_user_id: user.id }));
  const http = createFetch();
  const local = createClient(url, key, { ...options, global: { fetch: http } });
  await ok(local.auth.signInWithPassword(accounts.admin));
  const persons = Array.from({ length: 1002 }, (_, i) => ({
    id: String(i),
    full_name: "Mẫu",
    gender: "male",
  }));
  const relationships = persons
    .slice(1)
    .map((p) => ({ person_a: "0", person_b: p.id, type: "biological_child" }));
  await ok(
    local.rpc("import_gia_pha", { payload: { persons, relationships } }),
  );
  const app = loadLocal("utils/gia-pha.ts", {
    ...dep,
    "./supabase/queries": {
      getProfile: async () => ({ role: "admin", is_active: true }),
      getSupabase: async () => local,
    },
  });
  const tree = await app.giaPha(true);
  assert.equal(tree.persons.length, persons.length);
  assert.equal(tree.relationships.length, relationships.length);
  assert.equal(tree.canEdit, true);
});
server?.close();

// Chạy mã thật với các phụ thuộc được thay tại chỗ, không khởi động Next hay đọc cấu hình kết nối.
function loadLocal(fileName, dependencies) {
  const source = readFileSync(
    new URL("../../" + fileName, import.meta.url),
    "utf8",
  );
  const { outputText } = ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  compileFunction(outputText, ["exports", "require"], { filename: fileName })(
    exports,
    (name) => {
      assert(Object.hasOwn(dependencies, name), name);
      return dependencies[name];
    },
  );
  return exports;
}

async function sandbox(fault, block) {
  const base = createFetch({ fault });
  // block nhận (phương thức, đường dẫn), trả true thì yêu cầu đó báo lỗi.
  const fetch = async (input, init) => {
    const req = new Request(input, init);
    return block?.(req.method, new URL(req.url).pathname)
      ? Response.json({ message: "Lỗi thử", code: "XX000" }, { status: 400 })
      : base(req);
  };
  const db = createClient(url, key, { ...options, global: { fetch } });
  await ok(db.auth.signInWithPassword(accounts.admin));
  const actions = loadLocal("app/actions/data.ts", {
    crypto: nodeCrypto,
    "next/cache": { revalidatePath() {} },
    "@/utils/supabase/queries": {
      getSupabase: async () => db,
      getProfile: async () => ({ role: "admin", is_active: true }),
    },
  });
  return { db, ...actions };
}

for (const fault of ["midway", "missing", undefined]) {
  await test(
    "Phục hồi • " + (fault ?? "thành công và kiểm tra tệp"),
    async () => {
      const { db, importData, exportData } = await sandbox(fault);
      const snapshot = async () =>
        Promise.all(
          [
            "persons",
            "relationships",
            "person_details_private",
            "custom_events",
          ].map((name) => ok(db.from(name).select())),
        );
      const before = await snapshot();
      const branch = await exportData(before[0][0].id);
      assert.deepEqual(branch.person_details_private, []);
      assert.deepEqual(branch.custom_events, []);
      const payload = {
        persons: [
          { id: "a", full_name: "Thử", gender: "other" },
          { id: "b", full_name: "Con", gender: "female" },
        ],
        relationships: [
          { person_a: "a", person_b: "b", type: "adopted_child" },
        ],
        person_details_private: [{ person_id: "a", occupation: "Thợ" }],
        custom_events: [{ id: "e", name: "Họp", event_date: "2026-12-23" }],
      };
      for (const change of [
        { persons: [] },
        { persons: [...payload.persons, payload.persons[0]] },
        { relationships: [{ ...payload.relationships[0], person_b: "a" }] },
        { relationships: [{ ...payload.relationships[0], person_b: "c" }] },
        { person_details_private: [{ person_id: "c" }] },
        { custom_events: [...payload.custom_events, ...payload.custom_events] },
      ])
        assert((await importData({ ...payload, ...change })).error);
      assert.deepEqual(await snapshot(), before);
      assert((await member.rpc("import_gia_pha", { payload })).error);
      const result = await importData(payload);
      if (fault) {
        assert.match(
          result.error,
          fault === "missing" ? /20261223_import_gia_pha\.sql/ : /phục hồi/,
        );
        assert.deepEqual(await snapshot(), before);
      } else {
        assert.deepEqual(result.imported, {
          persons: 2,
          relationships: 1,
          person_details_private: 1,
          custom_events: 1,
        });
        assert.deepEqual(
          (await snapshot()).map((rows) => rows.length),
          [2, 1, 1, 1],
        );
        const backup = await exportData();
        assert((await importData(backup)).success);
      }
    },
  );
}

function formState() {
  // Giữ state và ref qua các lần gọi biểu mẫu, chỉ cần cây JSX và onSubmit.
  const slots = [];
  let index = 0;
  function useState(initial) {
    const i = index++;
    if (!(i in slots)) slots[i] = initial;
    return [
      slots[i],
      (value) => {
        slots[i] = value;
      },
    ];
  }
  function* nodes(node) {
    if (Array.isArray(node)) {
      for (const child of node) yield* nodes(child);
    } else if (node?.props) {
      yield node;
      yield* nodes(node.props.children);
    } else yield node;
  }
  return {
    useState,
    nodes,
    reset: () => {
      index = 0;
    },
  };
}

function memberForm(db, initialData) {
  const { useState, nodes, reset } = formState();
  const Form = loadLocal("components/MemberForm.tsx", {
    "react/jsx-runtime": jsx,
    react: {
      useState,
      useEffect() {},
      useId: () => "id",
      useRef: (current) => useState({ current })[0],
    },
    "./chung/ChanDung": {},
    "@/utils/supabase/client": { createClient: () => db },
    "@/utils/deceased": loadLocal("utils/deceased.ts", {}),
    "next/navigation": { useRouter: () => ({}) },
    "framer-motion": { motion: {} },
    "lucide-react": {},
    "lunar-javascript": {},
  }).default;
  let saved;
  const render = () => {
    reset();
    return [
      ...nodes(
        Form({
          initialData,
          isEditing: !!initialData,
          onSuccess: (id) => {
            saved = id;
          },
        }),
      ),
    ];
  };
  const field = (type) =>
    render().find((n) => n?.type === "input" && n.props.type === type).props;
  const submit = () =>
    render()
      .find((n) => n?.type === "form")
      .props.onSubmit({ preventDefault() {} });
  const remove = () =>
    render()
      .find(
        (n) =>
          n?.type === "button" &&
          [...nodes(n)].includes("Dùng hình tượng trưng"),
      )
      .props.onClick();
  return { render, field, submit, remove, saved: () => saved };
}

await test("Tải ảnh lỗi rồi lưu lại cùng hồ sơ", async () => {
  const { db } = await sandbox("avatar");
  const { render, field, submit, remove, saved } = memberForm(db);
  const name = "Thử lưu ảnh " + crypto.randomUUID();
  field("text").onChange({ target: { value: name } });
  field("file").onChange({ target: { files: [new File(["x"], "thu.webp")] } });
  await submit();
  assert(
    render().some(
      (n) =>
        typeof n === "string" && n.includes("Đã lưu hồ sơ, ảnh chưa tải được"),
    ),
  );
  const query = () =>
    ok(db.from("persons").select("id").eq("full_name", name).single());
  const first = await query();
  await submit();
  assert.deepEqual(await query(), first);
  remove();
  await submit();
  assert.equal(saved(), first.id);
  assert.deepEqual(await query(), first);
});

await test("Hủy gỡ ảnh, đổi ảnh và gỡ sau khi lưu", async () => {
  const { db } = await sandbox();
  const storage = db.storage.from("avatars");
  const path = "anh-cu.webp";
  await ok(storage.upload(path, new Blob(["cu"])));
  const old = storage.getPublicUrl(path).data.publicUrl;
  const person = await ok(
    db
      .from("persons")
      .insert({
        full_name: "Thử ảnh",
        gender: "other",
        avatar_url: old,
      })
      .select()
      .single(),
  );
  const read = () =>
    ok(db.from("persons").select().eq("id", person.id).single());
  memberForm(db, person).remove();
  assert.equal((await read()).avatar_url, old);
  assert.equal(await (await ok(storage.download(path))).text(), "cu");
  const edit = memberForm(db, person);
  edit
    .field("file")
    .onChange({ target: { files: [new File(["moi"], "anh.webp")] } });
  await edit.submit();
  const updated = await read();
  assert.notEqual(updated.avatar_url, old);
  assert((await storage.download(path)).error);
  const newPath = updated.avatar_url.split("/").pop();
  const last = memberForm(db, updated);
  last.remove();
  assert.equal(await (await ok(storage.download(newPath))).text(), "moi");
  await last.submit();
  assert.equal((await read()).avatar_url, null);
  assert((await storage.download(newPath)).error);
});

await test("Nối cha mẹ lỗi lần hai, chỉ thử lại quan hệ còn thiếu", async () => {
  const { db } = await sandbox("relationship");
  const [person, spouse] = await ok(db.from("persons").select().limit(2));
  const { useState, nodes, reset } = formState();
  let refresh;
  const Manager = loadLocal("components/RelationshipManager.tsx", {
    "react/jsx-runtime": jsx,
    react: {
      useState,
      useContext() {},
      useEffect() {},
      useCallback(fn) {
        refresh = fn;
        return fn;
      },
    },
    "@/utils/supabase/client": { createClient: () => db },
    "@/context/MemberListContext": { useMemberListView: () => ({}) },
    "@/utils/dateHelpers": { formatDisplayDate: () => "" },
    "@/utils/styleHelprs": { getAvatarBg: () => "" },
    "next/navigation": { useRouter: () => ({ refresh() {} }) },
    "lucide-react": {},
    "./chung/ChanDung": {},
    "./chung/HopThoai": { useXacNhan: () => [async () => true, null] },
  }).default;
  function render() {
    reset();
    return [...nodes(Manager({ person, canEdit: true, isAdmin: true }))];
  }
  const click = (label) =>
    render()
      .find(
        (n) =>
          n?.type === "button" && [n.props.children].flat().join("") === label,
      )
      .props.onClick();
  const change = (id, value) =>
    render()
      .find((n) => n?.props?.id === id)
      .props.onChange({ target: { value } });
  render();
  await refresh();
  click("Thêm con");
  change("bulk-spouse", spouse.id);
  change("child-name-0", "Con thử A");
  click("+ Thêm dòng");
  change("child-name-1", "Con thử B");
  await click("Lưu tất cả");
  const error = render().find((n) => n?.props?.role === "alert").props.children;
  assert.match(error, /Con thử A/);
  assert.doesNotMatch(error, /Con thử B/);
  const children = () =>
    ok(
      db
        .from("persons")
        .select("id")
        .in("full_name", ["Con thử A", "Con thử B"]),
    );
  const first = await children();
  assert.equal(first.length, 2);
  const links = () =>
    ok(
      db
        .from("relationships")
        .select()
        .in(
          "person_b",
          first.map((p) => p.id),
        ),
    );
  assert.equal((await links()).length, 3);
  await click("Lưu tất cả");
  assert.deepEqual(await children(), first);
  assert.equal((await links()).length, 4);
});

await test("Xóa ảnh album lỗi giữa chừng thì tệp ảnh vẫn còn", async () => {
  let blocked = false;
  const { db } = await sandbox(
    undefined,
    (method, path) =>
      blocked && method === "DELETE" && path.endsWith("/gallery_items"),
  );
  const storage = db.storage.from("gallery");
  await ok(storage.upload("giu.webp", new Blob(["anh"])));
  const {
    data: { user },
  } = await db.auth.getUser();
  const item = await ok(
    db
      .from("gallery_items")
      .insert({
        title: "Thử",
        image_url: storage.getPublicUrl("giu.webp").data.publicUrl,
        created_by: user.id,
      })
      .select()
      .single(),
  );
  const { useState, nodes, reset } = formState();
  const Grid = loadLocal("components/GalleryGrid.tsx", {
    "react/jsx-runtime": jsx,
    react: { useState },
    "@/utils/supabase/client": { createClient: () => db },
    "next/image": {},
    "./chung/HopThoai": {
      default: "div",
      useXacNhan: () => [async () => true, null],
    },
    "./anh-gia-dinh/album.module.css": { default: {} },
  }).default;
  const render = () => {
    reset();
    return [...nodes(Grid({ items: [item], isAdmin: true }))];
  };
  const click = (test) =>
    render()
      .find((n) => n?.type === "button" && test(n))
      .props.onClick();
  const open = () => click((n) => n.key === item.id);
  const remove = () =>
    click((n) => [n.props.children].flat().some((c) => /^Xóa/.test(c)));
  open();
  blocked = true;
  await remove();
  assert.equal(await (await ok(storage.download("giu.webp"))).text(), "anh");
  assert.equal(
    (await ok(db.from("gallery_items").select().eq("id", item.id))).length,
    1,
  );
  blocked = false;
  await remove();
  assert((await storage.download("giu.webp")).error);
  assert.equal(
    (await ok(db.from("gallery_items").select().eq("id", item.id))).length,
    0,
  );
});

await test("Áp dụng thứ bậc bị lỗi thì phải báo, không nhận là xong", async () => {
  for (const blocked of [true, false]) {
    const { db } = await sandbox(
      undefined,
      (method, path) =>
        blocked && method === "PATCH" && path.endsWith("/persons"),
    );
    const [persons, relationships] = await Promise.all(
      ["persons", "relationships"].map((name) => ok(db.from(name).select())),
    );
    persons[0].birth_order = 99;
    const { useState, nodes, reset } = formState();
    const Manager = loadLocal("components/LineageManager.tsx", {
      "react/jsx-runtime": jsx,
      react: { useState },
      "@/utils/supabase/client": { createClient: () => db },
      "./chung/TrangViec": { default: "div" },
    }).default;
    const page = () => {
      reset();
      const root = Manager({ persons, relationships });
      return [...nodes(root), ...nodes(root.props.nut)];
    };
    const click = (text) =>
      page()
        .find(
          (n) =>
            n?.type === "button" &&
            [n.props.children].flat().join("").startsWith(text),
        )
        .props.onClick();
    await click("Tính thử");
    await click("Áp dụng");
    const said = page().some(
      (n) => typeof n === "string" && n.startsWith("Chưa cập nhật đủ"),
    );
    assert.equal(said, blocked);
  }
});

await test("Không nạp được thông tin riêng thì không mở biểu mẫu sửa", async () => {
  for (const blocked of [true, false]) {
    const { db } = await sandbox(
      undefined,
      (method, path) => blocked && path.endsWith("/person_details_private"),
    );
    const [person] = await ok(db.from("persons").select("id").limit(1));
    const Page = loadLocal("app/dashboard/members/[id]/edit/page.tsx", {
      "react/jsx-runtime": jsx,
      "@/components/MemberForm": { default: "form" },
      "@/components/chung/TrangViec": { default: "div" },
      "@/utils/supabase/queries": {
        getProfile: async () => ({ role: "admin" }),
        getSupabase: async () => db,
      },
      "next/navigation": {
        notFound() {
          throw Error("notFound");
        },
      },
    }).default;
    const open = Page({ params: Promise.resolve({ id: person.id }) });
    if (blocked) await assert.rejects(open, /thông tin riêng/);
    else await open;
  }
});
