"use client";

import { DIFFICULTIES, TIME_LIMITS, type Difficulty } from "@/lib/recipes";

export type OptionForm = {
  servings: number;
  difficulty: Difficulty | "";
  maxMinutes: number;
  exclude: string;
};

export const DEFAULT_OPTIONS: OptionForm = { servings: 2, difficulty: "", maxMinutes: 0, exclude: "" };

type Props = {
  value: OptionForm;
  onChange: (next: OptionForm) => void;
};

export default function RecipeOptions({ value, onChange }: Props) {
  const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2";

  return (
    <fieldset className="rounded-2xl border border-slate-200 bg-white p-5">
      <legend className="sr-only">레시피 옵션</legend>
      <h2 className="mb-3 text-lg font-semibold">3. 옵션 (선택)</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">
          인원
          <select
            className={field}
            value={value.servings}
            onChange={(event) => onChange({ ...value, servings: Number(event.target.value) })}
          >
            {[1, 2, 3, 4, 5, 6].map((count) => (
              <option key={count} value={count}>
                {count}인분
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          난이도
          <select
            className={field}
            value={value.difficulty}
            onChange={(event) => onChange({ ...value, difficulty: event.target.value as Difficulty | "" })}
          >
            <option value="">상관없음</option>
            {DIFFICULTIES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          조리 시간
          <select
            className={field}
            value={value.maxMinutes}
            onChange={(event) => onChange({ ...value, maxMinutes: Number(event.target.value) })}
          >
            <option value={0}>상관없음</option>
            {TIME_LIMITS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes}분 이내
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="mt-3 block text-sm">
        제외할 재료 · 알레르기 (쉼표로 구분)
        <input
          className={field}
          value={value.exclude}
          maxLength={300}
          placeholder="예: 땅콩, 새우"
          onChange={(event) => onChange({ ...value, exclude: event.target.value })}
        />
      </label>
    </fieldset>
  );
}
