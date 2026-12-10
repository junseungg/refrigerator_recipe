import { badRequest, errorResponse, forbidden, isTrustedRequest, readJson } from "@/lib/api-guard";
import { authError, parseCredentials, tooManyAuthRequests } from "@/lib/auth-input";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) return forbidden();
  if (tooManyAuthRequests()) return errorResponse("RATE_LIMIT", "요청이 많아요. 잠시 후 다시 시도해 주세요.", 429);

  const credentials = parseCredentials(await readJson(request, 4096));
  if (!credentials) return badRequest("이메일과 비밀번호를 확인해 주세요.");

  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.signInWithPassword(credentials);
  // 계정이 있는지 드러나지 않는 문구를 쓴다.
  if (error) {
    return authError(error.code, "이메일 또는 비밀번호가 틀렸거나, 이메일 인증이 끝나지 않았어요.", 401);
  }
  return Response.json({ ok: true });
}
