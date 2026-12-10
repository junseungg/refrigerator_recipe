// 클라이언트와 서버가 함께 쓰는 재료 이름 규칙
export const MAX_INGREDIENTS = 50;
export const MAX_NAME_LENGTH = 20;

export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/** 중복 비교용 키: 공백과 대소문자를 무시한다. */
export function nameKey(name: string): string {
  return name.replace(/\s+/g, "").toLowerCase();
}

/** 모델 응답 정규화: 문자열만, 공백·빈 값·중복 제거, 최대 50개 */
export function normalizeIngredients(list: unknown[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const name = cleanName(item).slice(0, MAX_NAME_LENGTH).trim();
    if (!name || seen.has(nameKey(name))) continue;
    seen.add(nameKey(name));
    result.push(name);
    if (result.length >= MAX_INGREDIENTS) break;
  }
  return result;
}
