import { createSupabaseServer } from "@/lib/supabase/server";

/** 인증 메일 링크를 처리한다. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const supabase = await createSupabaseServer();

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && params.get("type") === "email") {
    ok = !(await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash })).error;
  }
  // 상대 경로로 보내 접속한 주소(localhost 또는 127.0.0.1)를 유지한다.
  return new Response(null, { status: 303, headers: { Location: `/?auth=${ok ? "confirmed" : "error"}` } });
}
