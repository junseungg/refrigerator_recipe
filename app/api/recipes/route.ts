import { badRequest, errorResponse, forbidden, isTrustedRequest, readJson, unauthorized } from "@/lib/api-guard";
import { nameKey } from "@/lib/ingredients";
import { fromRow, MAX_SAVED, PAGE_SIZE, RECIPE_COLUMNS, toRow } from "@/lib/saved-recipes";
import { getSession } from "@/lib/supabase/server";

const serverError = (where: string, code?: string) => {
  console.error(`[recipes] ${where}:`, code);
  return errorResponse("SERVER_ERROR", "처리하지 못했어요. 잠시 후 다시 시도해 주세요.", 502);
};

export async function GET(request: Request) {
  if (!isTrustedRequest(request)) return forbidden();
  const session = await getSession();
  if (!session) return unauthorized();

  const params = new URL(request.url).searchParams;
  // 사용자당 최대 200개라 한 번에 읽어 서버에서 검색·정렬한다.
  const { data, error } = await session.supabase
    .from("saved_recipes")
    .select(RECIPE_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(MAX_SAVED);
  if (error) return serverError("list", error.code);

  const query = nameKey(params.get("q") ?? "").slice(0, 60);
  const found = data
    .map(fromRow)
    .filter(
      (recipe) =>
        !query || [recipe.title, ...recipe.ingredients.map((item) => item.name)].some((v) => nameKey(v).includes(query)),
    );
  if (params.get("sort") === "name") found.sort((a, b) => a.title.localeCompare(b.title, "ko"));

  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(params.get("page")) || 1));
  return Response.json({
    recipes: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total: found.length,
    page,
    pages,
  });
}

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) return forbidden();
  const session = await getSession();
  if (!session) return unauthorized();

  const body = await readJson(request);
  const row = toRow(body?.recipe, body?.sourceIngredients);
  if (!row) return badRequest("저장할 수 없는 레시피예요.");

  const table = () => session.supabase.from("saved_recipes");
  const existing = () =>
    table()
      .select("id")
      .eq("title", row.title)
      .eq("ingredients_hash", row.ingredients_hash)
      .maybeSingle();

  const found = await existing();
  if (found.data) return Response.json({ id: found.data.id, already: true });

  const { count, error: countError } = await table().select("id", { count: "exact", head: true });
  if (countError) return serverError("count", countError.code);
  if ((count ?? 0) >= MAX_SAVED) {
    return errorResponse("LIMIT", `레시피는 ${MAX_SAVED}개까지 저장할 수 있어요.`, 409);
  }

  // user_id 는 보내지 않는다. DB 기본값 auth.uid() 와 RLS 가 결정한다.
  const { data, error } = await table().insert(row).select("id").single();
  if (error?.code === "23505") {
    const again = await existing();
    if (again.data) return Response.json({ id: again.data.id, already: true });
  }
  if (error || !data) return serverError("insert", error?.code);
  return Response.json({ id: data.id }, { status: 201 });
}
