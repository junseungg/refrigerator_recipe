import { errorResponse, forbidden, isTrustedRequest, unauthorized } from "@/lib/api-guard";
import { fromRow, RECIPE_COLUMNS } from "@/lib/saved-recipes";
import { getSession } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

// 남의 레시피도 RLS 때문에 0건이 되어, 없는 것과 똑같이 404 로 응답한다.
const notFound = () => errorResponse("NOT_FOUND", "레시피를 찾을 수 없어요.", 404);

async function resolve(request: Request, context: Context) {
  if (!isTrustedRequest(request)) return { response: forbidden() };
  const session = await getSession();
  if (!session) return { response: unauthorized() };
  const { id } = await context.params;
  if (!/^\d{1,15}$/.test(id)) return { response: notFound() };
  return { session, id: Number(id) };
}

export async function GET(request: Request, context: Context) {
  const { response, session, id } = await resolve(request, context);
  if (response) return response;
  const { data } = await session.supabase.from("saved_recipes").select(RECIPE_COLUMNS).eq("id", id).maybeSingle();
  return data ? Response.json(fromRow(data)) : notFound();
}

export async function DELETE(request: Request, context: Context) {
  const { response, session, id } = await resolve(request, context);
  if (response) return response;
  const { data, error } = await session.supabase.from("saved_recipes").delete().eq("id", id).select("id");
  if (error) {
    console.error("[recipes] delete:", error.code);
    return errorResponse("SERVER_ERROR", "삭제하지 못했어요.", 502);
  }
  return data.length ? Response.json({ ok: true }) : notFound();
}
