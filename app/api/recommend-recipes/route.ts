import { createRateLimiter, errorResponse, isTrustedRequest } from "@/lib/api-guard";
import { cleanName, normalizeIngredients } from "@/lib/ingredients";
import { ApiError } from "@/lib/openrouter";
import { generateRecipes } from "@/lib/recipe-generator";
import { MAX_AVOID_TITLES, parseOptions } from "@/lib/recipes";

const MAX_BODY_BYTES = 20 * 1024;

const tooManyRequests = createRateLimiter(10);

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) {
    return errorResponse("FORBIDDEN", "허용되지 않은 요청이에요.", 403);
  }
  if (tooManyRequests()) {
    return errorResponse("RATE_LIMIT", "요청이 많아요. 잠시 후 다시 시도해 주세요.", 429);
  }

  const raw = await request.text();
  let body: Record<string, unknown> | null = null;
  if (raw.length <= MAX_BODY_BYTES) {
    try {
      body = JSON.parse(raw);
    } catch {
      // 아래에서 재료 없음으로 처리
    }
  }

  const ingredients = normalizeIngredients(Array.isArray(body?.ingredients) ? body.ingredients : []);
  if (ingredients.length === 0) {
    return errorResponse("NO_INGREDIENTS", "재료를 하나 이상 추가해 주세요.", 400);
  }
  const avoidTitles = (Array.isArray(body?.avoidTitles) ? body.avoidTitles : [])
    .flatMap((title) => (typeof title === "string" ? [cleanName(title).slice(0, 60)] : []))
    .filter(Boolean)
    .slice(-MAX_AVOID_TITLES);

  try {
    const recipes = await generateRecipes(ingredients, parseOptions(body?.options), avoidTitles, request.signal);
    return Response.json({ recipes });
  } catch (error) {
    if (error instanceof ApiError) {
      return errorResponse(error.code, error.message, error.status);
    }
    return errorResponse("UPSTREAM_ERROR", "알 수 없는 오류가 났어요.", 500);
  }
}
