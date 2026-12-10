// 서버 전용: 저장 레시피의 검증과 변환
import { createHash } from "node:crypto";
import { cleanName, nameKey, normalizeIngredients } from "./ingredients";
import { DIFFICULTIES, type Recipe, type RecipeIngredient } from "./recipes";

export const MAX_SAVED = 200;
export const PAGE_SIZE = 20;
export const RECIPE_COLUMNS =
  "id, title, summary, servings, time_minutes, difficulty, ingredients, steps, tips, created_at";

export type SavedRecipe = Recipe & { id: number; createdAt: string };

function text(value: unknown, max: number): string {
  return typeof value === "string" ? cleanName(value).slice(0, max) : "";
}

function integer(value: unknown, min: number, max: number, fallback: number): number {
  const number = Math.round(Number(value));
  return number >= min && number <= max ? number : fallback;
}

/** 클라이언트가 보낸 레시피를 저장할 행으로 바꾼다. 형식이 틀리면 null. */
export function toRow(raw: unknown, source: unknown) {
  const value = raw as Record<string, unknown> | null;
  if (!value || !Array.isArray(value.ingredients) || !Array.isArray(value.steps)) return null;

  const title = text(value.title, 60);
  const ingredients: RecipeIngredient[] = value.ingredients.slice(0, 30).flatMap((item) => {
    const name = text(item?.name, 30);
    return name ? [{ name, amount: text(item.amount, 30), have: item.have === true, pantry: item.pantry === true }] : [];
  });
  const steps = value.steps.slice(0, 20).map((step) => text(step, 300)).filter(Boolean);
  if (!title || ingredients.length === 0 || steps.length === 0) return null;

  const key = ingredients.map((item) => nameKey(item.name)).sort().join("|");
  return {
    title,
    summary: text(value.summary, 200),
    servings: integer(value.servings, 1, 100, 2),
    time_minutes: integer(value.time_minutes, 1, 600, 30),
    difficulty: DIFFICULTIES.find((item) => item === value.difficulty) ?? "보통",
    ingredients,
    steps,
    tips: text(value.tips, 300),
    source_ingredients: normalizeIngredients(Array.isArray(source) ? source : []),
    ingredients_hash: createHash("sha256").update(key).digest("hex"),
  };
}

export function fromRow(row: Record<string, unknown>): SavedRecipe {
  const ingredients = (row.ingredients ?? []) as RecipeIngredient[];
  const counted = ingredients.filter((item) => !item.pantry);
  return {
    id: row.id as number,
    title: row.title as string,
    summary: (row.summary ?? "") as string,
    servings: row.servings as number,
    time_minutes: row.time_minutes as number,
    difficulty: row.difficulty as Recipe["difficulty"],
    ingredients,
    steps: (row.steps ?? []) as string[],
    tips: (row.tips ?? "") as string,
    matchRate: counted.length ? counted.filter((item) => item.have).length / counted.length : 1,
    createdAt: row.created_at as string,
  };
}
