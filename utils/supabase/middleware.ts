import { tiep } from "../tiep";
import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { loiXacThucTamThoi } from "./server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY;

export async function updateSession(request: NextRequest) {
  // If env vars are missing, we cannot create a supabase client
  if (!supabaseUrl || !supabaseKey) {
    if (request.nextUrl.pathname !== "/missing-db-config") {
      const url = request.nextUrl.clone();
      url.pathname = "/missing-db-config";
      return NextResponse.redirect(url);
    }
    return NextResponse.next({ request });
  }

  // Giữ cả cookie và chỉ thị chống lưu đệm khi chuyển hướng sau khi làm mới phiên.
  const changes: Parameters<SetAllCookies>[0] = [];
  const headers = new Headers();
  function respond(url?: URL) {
    const response = url
      ? NextResponse.redirect(url, { headers })
      : NextResponse.next({ request, headers });
    for (const { name, value, options } of changes)
      response.cookies.set(name, value, options);
    return response;
  }

  const supabase = createServerClient(supabaseUrl!, supabaseKey!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, responseHeaders) {
        for (const { name, value, options } of cookiesToSet) {
          if (options.maxAge === 0) request.cookies.delete(name);
          else request.cookies.set(name, value);
        }
        changes.push(...cookiesToSet);
        for (const [key, value] of Object.entries(responseHeaders))
          headers.set(key, value);
      },
    },
  });

  // Do not run code between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with cross-browser cookies across mobile browsers.
  // https://supabase.com/docs/guides/auth/server-side/nextjs

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  // Server Action tự kiểm quyền. Không gửi lại POST sang trang đăng nhập.
  if (request.method !== "GET" && request.method !== "HEAD") return respond();
  if (loiXacThucTamThoi(authError)) return respond();

  const { pathname, searchParams, search } = request.nextUrl;
  if (
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/") ||
    pathname === "/login"
  ) {
    const { data, error } = user
      ? await supabase
          .from("profiles")
          .select("is_active")
          .eq("id", user.id)
          .maybeSingle()
      : { data: null, error: null };
    if (error && ["PGRST205", "42P01"].includes(error.code))
      return respond(new URL("/setup", request.url));
    // Trang sẽ đọc lại hồ sơ và hiện màn hình thử lại nếu lỗi vẫn còn.
    if (error) return respond();
    if (pathname === "/login") {
      if (data?.is_active)
        return respond(
          new URL(tiep(searchParams.get("tiep")), request.url),
        );
    } else if (!data?.is_active) {
      const member = pathname.match(/^\/dashboard\/members\/([^/]+)$/)?.[1];
      const url = new URL("/dashboard/members", request.url);
      if (member && member !== "new") {
        url.search = new URLSearchParams({
          view: "hall",
          id: member,
          memberModalId: member,
        }).toString();
        return respond(url);
      }
      if (
        searchParams.has("chieu") ||
        ![
          "/dashboard",
          "/dashboard/members",
          "/dashboard/events",
          "/dashboard/kinship",
          "/dashboard/stats",
        ].includes(pathname)
      ) {
        url.pathname = "/login";
        url.searchParams.set("tiep", tiep(pathname + search));
        return respond(url);
      }
    }
  }
  return respond();
}
