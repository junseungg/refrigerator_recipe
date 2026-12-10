import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_OPTIONS } from "@/lib/supabase/server";

/** 만료가 가까운 로그인 세션을 갱신해 쿠키에 반영한다. */
export async function proxy(request: NextRequest) {
  // 인증 메일 링크가 첫 화면으로 돌아온 경우에도 처리한다.
  if (request.nextUrl.pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const target = request.nextUrl.clone();
    target.pathname = "/auth/confirm";
    return NextResponse.rewrite(target);
  }

  let response = NextResponse.next({ request });
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !request.cookies.getAll().some(({ name }) => name.startsWith("sb-"))) return response;

  const supabase = createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [header, value] of Object.entries(headers ?? {})) response.headers.set(header, value);
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
