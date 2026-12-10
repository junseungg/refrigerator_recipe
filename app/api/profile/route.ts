import { badRequest, errorResponse, forbidden, isTrustedRequest, readJson, unauthorized } from "@/lib/api-guard";
import { loadProfile, parseExcluded, parseNickname } from "@/lib/profile";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getSession } from "@/lib/supabase/server";

const serverError = () => errorResponse("SERVER_ERROR", "처리하지 못했어요. 잠시 후 다시 시도해 주세요.", 502);

export async function GET(request: Request) {
  if (!isTrustedRequest(request)) return forbidden();
  const session = await getSession();
  if (!session) return unauthorized();
  try {
    return Response.json(await loadProfile(session));
  } catch (error) {
    console.error("[profile]", (error as Error).message);
    return serverError();
  }
}

export async function PATCH(request: Request) {
  if (!isTrustedRequest(request)) return forbidden();
  const session = await getSession();
  if (!session) return unauthorized();

  const body = await readJson(request, 4096);
  const nickname = parseNickname(body?.nickname);
  const servings = Number(body?.defaultServings);
  if (!nickname) return badRequest("닉네임은 2~20자로 입력해 주세요.");
  if (!Number.isInteger(servings) || servings < 1 || servings > 6) return badRequest("인원은 1~6명이에요.");

  const { error } = await session.supabase.from("profiles").upsert({
    id: session.userId,
    nickname,
    default_servings: servings,
    excluded_ingredients: parseExcluded(body?.excluded),
  });
  if (error) {
    console.error("[profile] update:", error.code);
    return serverError();
  }
  return Response.json(await loadProfile(session));
}

export async function DELETE(request: Request) {
  if (!isTrustedRequest(request)) return forbidden();
  const session = await getSession();
  if (!session) return unauthorized();
  // 되돌릴 수 없는 작업이라 서버에 세션이 살아 있는지 다시 확인한다.
  const { data } = await session.supabase.auth.getUser();
  if (!data.user) return unauthorized();

  await session.supabase.auth.signOut();
  // 프로필과 저장 레시피는 on delete cascade 로 함께 삭제된다.
  const { error } = await createSupabaseAdmin().auth.admin.deleteUser(data.user.id);
  if (error) {
    console.error("[profile] delete:", error.code);
    return serverError();
  }
  return Response.json({ ok: true });
}
