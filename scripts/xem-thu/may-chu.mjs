import { publicTree, register, approve, personal } from "./quyen.mjs";
import { createServer } from "node:http";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { accounts, seed, row } from "./du-lieu.mjs";
import { rest, check, importGiaPha } from "./rest.mjs";

export const url = "http://127.0.0.1:4328";
export const key = "sb_publishable_xem_thu";
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const empty = () => new Response(null, { status: 204 });

function authStore(db, files) {
  db.dang_ky = [];
  const metadata = new Map();
  for (const u of db.profiles)
    u.person_id =
      u.role === "member"
        ? (db.persons.find((r) => r.generation === 4 && !r.is_deceased)?.id ??
          db.persons.at(-1)?.id ??
          null)
        : null;
  const secret = randomBytes(32);
  const credentials = new Map(db.profiles.map((p) => [p.id, accounts[p.role]]));
  const sessions = new Map(),
    refresh = new Map();
  const find = (email) =>
    db.profiles.find(
      (p) => credentials.get(p.id).email === email?.trim().toLowerCase(),
    );
  function user(p) {
    return {
      id: p.id,
      email: credentials.get(p.id).email,
      aud: "authenticated",
      role: "authenticated",
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: metadata.get(p.id) ?? {},
      created_at: p.created_at,
      updated_at: p.updated_at,
      email_confirmed_at: p.created_at,
      identities: [],
    };
  }
  function add(email, password, role = "member", is_active = false) {
    check(
      email && password && !find(email),
      "Email đã dùng hoặc thiếu thông tin",
      422,
      "user_already_exists",
    );
    check(
      ["admin", "editor", "member"].includes(role),
      "Sai vai trò",
      400,
      "22P02",
    );
    const p = row("profiles", { role, is_active, person_id: null });
    credentials.set(p.id, { email: email.trim().toLowerCase(), password });
    db.profiles.push(p);
    return p;
  }
  function issue(p) {
    const u = user(p),
      iat = Math.floor(Date.now() / 1000),
      expires_in = 86400 * 30,
      exp = iat + expires_in;
    const content =
      encode({ alg: "HS256", typ: "JWT" }) +
      "." +
      encode({
        ...u,
        sub: p.id,
        iss: url + "/auth/v1",
        iat,
        exp,
        session_id: randomUUID(),
        aal: "aal1",
      });
    const access_token =
      content +
      "." +
      createHmac("sha256", secret).update(content).digest("base64url");
    const refresh_token = randomUUID();
    sessions.set(access_token, { p, refresh_token, exp });
    refresh.set(refresh_token, access_token);
    return Response.json({
      access_token,
      refresh_token,
      expires_in,
      expires_at: exp,
      token_type: "bearer",
      user: u,
    });
  }
  function revoke(token) {
    refresh.delete(sessions.get(token)?.refresh_token);
    sessions.delete(token);
  }
  function lookup(token) {
    const s = sessions.get(token);
    return s && s.exp > Date.now() / 1000 && credentials.has(s.p.id)
      ? s.p
      : null;
  }
  function auth(action, token, b, grant) {
    if (action === "signup") {
      const p = add(b.email, b.password);
      metadata.set(p.id, b.data);
      register(db, p, b.data);
      return issue(p);
    }
    if (action === "token") {
      if (grant === "refresh_token") {
        const old = refresh.get(b.refresh_token),
          p = sessions.get(old)?.p;
        check(
          p && credentials.has(p.id),
          "Phiên đã hết hạn",
          400,
          "refresh_token_not_found",
        );
        revoke(old);
        return issue(p);
      }
      const p = find(b.email);
      check(
        p && credentials.get(p.id).password === b.password,
        "Invalid login credentials",
        400,
        "invalid_credentials",
      );
      return issue(p);
    }
    const p = lookup(token);
    check(p, "Chưa đăng nhập", 401, "session_not_found");
    if (action === "user") return Response.json(user(p));
    check(action === "logout");
    revoke(token);
    return empty();
  }
  function rpc(name, p, b) {
    if (name === "gia_pha_cong_khai") return Response.json(publicTree(db));
    check(p);
    if (name === "is_thanh_vien") return Response.json(p.is_active);
    if (name === "is_admin" || name === "is_editor")
      return Response.json(p.is_active && name === "is_" + p.role);
    if (name === "ho_so_cua_toi" || name === "sua_ho_so_cua_toi")
      return personal(
        db,
        p.is_active ? p : {},
        b,
        name.startsWith("sua"),
        files,
        url,
      );
    check(p.is_active && p.role === "admin");
    if (name === "get_admin_users")
      return Response.json(
        db.profiles
          .map(({ id, role, is_active, created_at, person_id }) => {
            const d = db.dang_ky.find((r) => r.user_id === id);
            return {
              id,
              role,
              is_active,
              created_at,
              person_id,
              email: credentials.get(id).email,
              vai: d?.vai ?? null,
              ho_ten: d?.ho_ten ?? null,
              ten_lien_quan: d?.ten_lien_quan ?? null,
            };
          })
          .reverse(),
      );
    if (name === "admin_create_user") {
      check(typeof b.new_active === "boolean");
      return Response.json(
        add(b.new_email, b.new_password, b.new_role, b.new_active).id,
      );
    }
    const target = db.profiles.find((r) => r.id === b.target_user_id);
    check(target, "Không có tài khoản", 404);
    if (name === "duyet_dang_ky" || name === "them_va_duyet") {
      approve(db, target, b, name === "them_va_duyet");
      return empty();
    }
    if (target === p)
      check(
        (name === "set_user_role" && b.new_role === "admin") ||
          (name === "set_user_active_status" && b.new_status === true),
      );
    if (name !== "delete_user")
      check(!db.dang_ky.some((r) => r.user_id === target.id));
    switch (name) {
      case "delete_user":
        check(target !== p);
        credentials.delete(target.id);
        db.dang_ky = db.dang_ky.filter((r) => r.user_id !== target.id);
        db.profiles = db.profiles.filter((r) => r !== target);
        break;
      case "set_user_role":
        check(["admin", "editor", "member"].includes(b.new_role));
        target.role = b.new_role;
        break;
      case "set_user_active_status":
        check(typeof b.new_status === "boolean");
        target.is_active = b.new_status;
        break;
      default:
        check(false, "Không có hàm", 404);
    }
    target.updated_at = new Date().toISOString();
    return empty();
  }
  return { auth, rpc, lookup };
}

async function storage(files, req, path, p) {
  const [bucket, ...parts] = path.replace(/^public\//, "").split("/");
  const name = parts.join("/"),
    id = bucket + "/" + name;
  check(["gallery", "avatars"].includes(bucket));
  if (req.method === "GET") {
    if (!path.startsWith("public/")) check(p?.is_active);
    const file = files.get(id);
    check(file, "Không có ảnh", 404);
    return new Response(file.blob, {
      headers: { "X-Content-Type-Options": "nosniff" },
    });
  }
  check(p?.is_active);
  const authorize = (k) =>
    check(
      bucket !== "avatars" ||
        ["admin", "editor"].includes(p.role) ||
        (p.person_id &&
          k.startsWith("avatars/" + p.person_id + "/") &&
          !/(^|\/)[.]{1,2}(\/|$)|%/.test(k)),
    );
  if (req.method !== "DELETE") authorize(id);
  const allowed = (k) =>
    bucket === "avatars" || p.role === "admin" || files.get(k)?.owner === p.id;
  if (req.method === "DELETE") {
    const removed = [];
    const prefixes = (await req.json()).prefixes;
    for (const prefix of prefixes) authorize(bucket + "/" + prefix);
    for (const prefix of prefixes) {
      const k = bucket + "/" + prefix;
      if (allowed(k) && files.delete(k)) removed.push({ name: prefix });
    }
    return Response.json(removed);
  }
  if (files.has(id))
    check(
      allowed(id) &&
        (req.method === "PUT" || req.headers.get("x-upsert") === "true"),
      "Ảnh đã có",
      409,
    );
  const multipart = req.headers.get("content-type")?.startsWith("multipart/");
  const blob = multipart ? (await req.formData()).get("") : await req.blob();
  check(blob instanceof Blob, "Thiếu ảnh", 400);
  const Id = randomUUID();
  files.set(id, { blob, owner: p.id });
  return Response.json({ Key: id, Id });
}

// Lỗi thử chỉ cấu hình tại máy chủ, không nhận từ nội dung yêu cầu.
export function createFetch({ fault } = {}) {
  const db = seed(),
    files = new Map(),
    { auth, rpc, lookup } = authStore(db, files);
  let linkAttempts = 0;
  async function route(req) {
    if (req.method === "OPTIONS") return empty();
    const { pathname, searchParams } = new URL(req.url);
    const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
    const profile = lookup(token);
    if (
      fault === "avatar" &&
      req.method === "POST" &&
      pathname.startsWith("/storage/v1/object/avatars/")
    )
      check(false, "Lỗi tải ảnh thử", 500);
    if (pathname.startsWith("/storage/v1/object/"))
      return storage(
        files,
        req,
        decodeURIComponent(pathname.slice("/storage/v1/object/".length)),
        profile,
      );
    const body = JSON.parse((await req.text()) || "{}");
    const [, service, version, name, fn] = pathname.split("/");
    check(version === "v1", "Sai đường dẫn", 404);
    if (service === "auth")
      return auth(name, token, body, searchParams.get("grant_type"));
    check(service === "rest", "Sai đường dẫn", 404);
    if (name === "rpc" && fn === "import_gia_pha") {
      check(req.method === "POST");
      return importGiaPha(db, profile, body.payload, fault);
    }
    if (
      fault === "relationship" &&
      name === "relationships" &&
      req.method === "POST" &&
      ++linkAttempts === 2
    )
      check(false, "Lỗi nối thử", 500);
    if (name === "rpc") return rpc(fn, profile, body);
    return rest(db, name, profile, req, searchParams, body);
  }
  return async (input, init) => {
    const req = new Request(input, init);
    const origin = req.headers.get("origin");
    if (origin && !/^http:\/\/(127\.0\.0\.1|localhost):310[01]$/.test(origin))
      return new Response(null, { status: 403 });
    let res;
    try {
      res = await route(req);
    } catch (e) {
      res = Response.json(
        {
          message: e.message,
          msg: e.message,
          code: e.code || "invalid_request",
          error_code: e.code,
        },
        { status: e.status || 400 },
      );
    }
    res.headers.set(
      "Access-Control-Allow-Origin",
      origin || "http://127.0.0.1:3100",
    );
    res.headers.set(
      "Access-Control-Allow-Headers",
      req.headers.get("access-control-request-headers") || "*",
    );
    res.headers.set(
      "Access-Control-Allow-Methods",
      "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS",
    );
    res.headers.set("Access-Control-Expose-Headers", "Content-Range");
    res.headers.set("Cache-Control", "no-store");
    return res;
  };
}
export function listen() {
  const handle = createFetch({ fault: process.env.XEM_THU_LOI });
  const server = createServer(async (req, res) => {
    try {
      const { method, headers } = req;
      const response = await handle(url + req.url, {
        method,
        headers,
        ...(["GET", "HEAD"].includes(method)
          ? {}
          : { body: req, duplex: "half" }),
      });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(400).end();
    }
  });
  return server.listen(4328, "127.0.0.1");
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  listen();
