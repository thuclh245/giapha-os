import { tiep } from "../tiep";
import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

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

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(supabaseUrl!, supabaseKey!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  // Do not run code between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with cross-browser cookies across mobile browsers.
  // https://supabase.com/docs/guides/auth/server-side/nextjs

  const {
    data: { user },
  } = await supabase.auth.getUser();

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
      return NextResponse.redirect(new URL("/setup", request.url));
    if (pathname === "/login") {
      if (data?.is_active)
        return NextResponse.redirect(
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
        return NextResponse.redirect(url);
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
        return NextResponse.redirect(url);
      }
    }
  }
  return supabaseResponse;
}
