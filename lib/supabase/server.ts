// 서버 전용: 로그인한 사용자의 세션으로 Supabase 에 접근한다 (RLS 적용).
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// 브라우저에서는 Supabase 를 직접 쓰지 않으므로 세션 쿠키를 스크립트가 읽지 못하게 한다.
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "1",
};

export function supabaseEnv() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY 가 설정되지 않았습니다.");
  return { url, key };
}

export async function createSupabaseServer() {
  const store = await cookies();
  const { url, key } = supabaseEnv();
  return createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        for (const { name, value, options } of list) store.set(name, value, options);
      },
    },
  });
}

/** 로그인한 사용자를 확인한다. 아니면 null. */
export async function getSession() {
  const supabase = await createSupabaseServer();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return {
    supabase,
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    // user_metadata 는 사용자가 바꿀 수 있으므로 표시용 닉네임 초기값에만 쓴다.
    metaNickname: (claims.user_metadata as { nickname?: unknown } | undefined)?.nickname,
  };
}

export type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;
