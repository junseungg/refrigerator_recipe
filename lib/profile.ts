// 서버 전용: 프로필 조회와 최초 생성
import { cleanName, normalizeIngredients } from "./ingredients";
import type { Session } from "./supabase/server";

export type Profile = {
  email: string;
  nickname: string;
  defaultServings: number;
  excluded: string[];
};

export function parseNickname(value: unknown): string | null {
  const name = typeof value === "string" ? cleanName(value) : "";
  return name.length >= 2 && name.length <= 20 ? name : null;
}

export function parseExcluded(value: unknown): string[] {
  return normalizeIngredients(Array.isArray(value) ? value : []).slice(0, 20);
}

/** 프로필이 없으면 만들어서 돌려준다. */
export async function loadProfile({ supabase, userId, email, metaNickname }: Session): Promise<Profile> {
  const columns = "nickname, default_servings, excluded_ingredients";
  let { data, error } = await supabase.from("profiles").select(columns).eq("id", userId).maybeSingle();
  if (!error && !data) {
    ({ data, error } = await supabase
      .from("profiles")
      .upsert({ id: userId, nickname: parseNickname(metaNickname) ?? "사용자" })
      .select(columns)
      .single());
  }
  if (error || !data) throw new Error(`profile: ${error?.code}`);
  return {
    email,
    nickname: data.nickname,
    defaultServings: data.default_servings,
    excluded: data.excluded_ingredients,
  };
}
