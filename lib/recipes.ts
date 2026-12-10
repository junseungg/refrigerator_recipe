// 클라이언트와 서버가 함께 쓰는 레시피 타입과 검증 규칙
import { cleanName, nameKey, normalizeIngredients } from "./ingredients";

export const RECIPE_COUNT = 3;
export const DIFFICULTIES = ["쉬움", "보통", "어려움"] as const;
export const TIME_LIMITS = [15, 30, 60] as const;
export const MAX_EXCLUDES = 20;
export const MAX_AVOID_TITLES = 20;

export type Difficulty = (typeof DIFFICULTIES)[number];

export type RecipeOptions = {
  servings: number;
  difficulty: Difficulty | null;
  maxMinutes: number | null;
  exclude: string[];
};

export type RecipeIngredient = {
  name: string;
  amount: string;
  have: boolean;
  /** 소금·식용유처럼 집에 있다고 가정하는 재료 */
  pantry: boolean;
};

export type Recipe = {
  title: string;
  summary: string;
  servings: number;
  time_minutes: number;
  difficulty: Difficulty;
  ingredients: RecipeIngredient[];
  steps: string[];
  tips: string;
  /** 상비 재료를 뺀 재료 중 보유한 비율 (0~1) */
  matchRate: number;
};

const PANTRY = new Set(
  ["물", "소금", "후추", "후춧가루", "설탕", "간장", "식용유", "올리브유", "참기름"].map(nameKey),
);

const SYNONYMS: Record<string, string> = { 계란: "달걀", 파: "대파", 쇠고기: "소고기" };

/** 보유 여부 비교용 키: 괄호 설명을 떼고 흔한 동의어를 맞춘다. */
function matchKey(name: string): string {
  const key = nameKey(name.replace(/\([^)]*\)/g, ""));
  return SYNONYMS[key] ?? key;
}

export function parseOptions(raw: unknown): RecipeOptions {
  const value = (raw ?? {}) as Record<string, unknown>;
  const servings = Number(value.servings);
  const exclude = Array.isArray(value.exclude) ? value.exclude : [];
  return {
    servings: Number.isInteger(servings) && servings >= 1 && servings <= 6 ? servings : 2,
    difficulty: DIFFICULTIES.find((item) => item === value.difficulty) ?? null,
    maxMinutes: TIME_LIMITS.find((item) => item === value.maxMinutes) ?? null,
    exclude: normalizeIngredients(exclude).slice(0, MAX_EXCLUDES),
  };
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? cleanName(value).slice(0, max) : "";
}

function toRecipe(raw: unknown, owned: Set<string>, options: RecipeOptions): Recipe | null {
  const value = raw as Record<string, unknown> | null;
  if (!value || !Array.isArray(value.ingredients) || !Array.isArray(value.steps)) return null;

  const title = text(value.title, 60);
  const minutes = Math.round(Number(value.time_minutes));
  const ingredients: RecipeIngredient[] = value.ingredients.slice(0, 30).flatMap((item) => {
    const name = text(item?.name, 30);
    if (!name) return [];
    const pantry = PANTRY.has(matchKey(name));
    // 모델의 have 값은 믿지 않고 사용자 재료 목록과 다시 대조한다.
    return [{ name, amount: text(item?.amount, 30), have: owned.has(matchKey(name)), pantry }];
  });
  const steps = value.steps
    .slice(0, 20)
    .map((step) => text(step, 300).replace(/^\d+[.)]\s*/, ""))
    .filter(Boolean);
  if (!title || !(minutes > 0) || ingredients.length === 0 || steps.length === 0) return null;

  const counted = ingredients.filter((item) => !item.pantry);
  const servings = Number(value.servings);
  return {
    title,
    summary: text(value.summary, 200),
    servings: Number.isInteger(servings) && servings > 0 ? servings : options.servings,
    time_minutes: Math.min(minutes, 600),
    difficulty: DIFFICULTIES.find((item) => item === value.difficulty) ?? "보통",
    ingredients,
    steps,
    tips: text(value.tips, 300),
    matchRate: counted.length ? counted.filter((item) => item.have).length / counted.length : 1,
  };
}

/** 알레르기 대비: 이름이 조금이라도 겹치면 제외한다. */
function usesExcluded(recipe: Recipe, exclude: string[]): boolean {
  const names = [recipe.title, ...recipe.ingredients.map((item) => item.name)].map(nameKey);
  return exclude.some((word) => names.some((name) => name.includes(nameKey(word))));
}

/**
 * 모델이 돌려준 값을 검증해 일치도 높은 순으로 정렬한다.
 * 형식이 틀리면 null, 추천할 것이 없으면 빈 배열.
 */
export function toRecipes(value: unknown, ingredients: string[], options: RecipeOptions): Recipe[] | null {
  const list = (value as { recipes?: unknown })?.recipes;
  if (!Array.isArray(list)) return null;
  const owned = new Set(ingredients.map(matchKey));
  const recipes = list.flatMap((item) => toRecipe(item, owned, options) ?? []);
  if (list.length > 0 && recipes.length === 0) return null;
  return recipes
    .filter((recipe) => !usesExcluded(recipe, options.exclude))
    .slice(0, 5)
    .sort((a, b) => b.matchRate - a.matchRate);
}
