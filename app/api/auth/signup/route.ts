import { badRequest, errorResponse, forbidden, isTrustedRequest, readJson } from "@/lib/api-guard";
import { authError, isStrongPassword, parseCredentials, tooManyAuthRequests } from "@/lib/auth-input";
import { parseNickname } from "@/lib/profile";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) return forbidden();
  if (tooManyAuthRequests()) return errorResponse("RATE_LIMIT", "요청이 많아요. 잠시 후 다시 시도해 주세요.", 429);

  const body = await readJson(request, 4096);
  const credentials = parseCredentials(body);
  const nickname = parseNickname(body?.nickname);
  if (!credentials) return badRequest("이메일과 비밀번호를 확인해 주세요.");
  if (!isStrongPassword(credentials.password)) return badRequest("비밀번호는 영문과 숫자를 포함해 8자 이상이어야 해요.");
  if (!nickname) return badRequest("닉네임은 2~20자로 입력해 주세요.");

  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.signUp({
    ...credentials,
    options: {
      data: { nickname },
      // host 는 isTrustedRequest 에서 로컬 주소인지 확인했다.
      emailRedirectTo: `http://${request.headers.get("host")}/auth/confirm`,
    },
  });
  if (error) return authError(error.code, "가입하지 못했어요. 입력을 확인하고 다시 시도해 주세요.");
  return Response.json({ needsConfirmation: !data.session });
}
