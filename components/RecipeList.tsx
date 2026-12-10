"use client";

import type { Recipe, RecipeIngredient } from "@/lib/recipes";

type Props = {
  recipes: Recipe[] | null;
  loading: boolean;
  error: string | null;
  stale: boolean;
  onRetry: () => void;
  onAgain: () => void;
  onCancel: () => void;
  /** 저장된 레시피의 키 → 저장 id */
  saved: Record<string, number>;
  savingKey: string | null;
  saveError: string | null;
  onToggleSave: (recipe: Recipe) => void;
};

function ingredientStyle(item: RecipeIngredient) {
  if (item.have) return "border-emerald-300 bg-emerald-50 text-emerald-900";
  if (item.pantry) return "border-slate-200 bg-slate-100 text-slate-700";
  return "border-orange-300 bg-orange-50 text-orange-900";
}

function ingredientState(item: RecipeIngredient) {
  return item.have ? "보유" : item.pantry ? "상비" : "부족";
}

/** 화면에서 같은 레시피를 알아보기 위한 키 */
export function recipeKey(recipe: Recipe): string {
  return JSON.stringify([recipe.title, recipe.ingredients.map((item) => item.name)]);
}

export function RecipeCard({ recipe, action }: { recipe: Recipe; action?: React.ReactNode }) {
  const counted = recipe.ingredients.filter((item) => !item.pantry);
  const owned = counted.filter((item) => item.have).length;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-lg font-semibold">{recipe.title}</h3>
        {action}
      </div>
      <p className="mt-1 text-sm text-slate-600">{recipe.summary}</p>
      <ul className="mt-3 flex flex-wrap gap-2 text-xs font-medium">
        <li className="rounded bg-slate-100 px-2 py-1">⏱ {recipe.time_minutes}분</li>
        <li className="rounded bg-slate-100 px-2 py-1">난이도 {recipe.difficulty}</li>
        <li className="rounded bg-slate-100 px-2 py-1">{recipe.servings}인분</li>
      </ul>

      <div className="mt-3">
        <p className="text-sm font-medium">
          보유 {owned}/{counted.length}
        </p>
        <progress
          className="h-2 w-full accent-emerald-700"
          value={recipe.matchRate}
          max={1}
          aria-label={`${recipe.title} 재료 일치도 ${Math.round(recipe.matchRate * 100)}%`}
        />
      </div>

      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="재료">
        {recipe.ingredients.map((item, index) => (
          <li key={index} className={`rounded-full border px-2.5 py-0.5 text-xs ${ingredientStyle(item)}`}>
            {item.name}
            <span className="sr-only"> ({ingredientState(item)})</span>
          </li>
        ))}
      </ul>

      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold text-emerald-800">자세히 보기</summary>
        <h4 className="mt-3 text-sm font-semibold">재료</h4>
        <ul className="mt-1 text-sm">
          {recipe.ingredients.map((item, index) => (
            <li key={index}>
              {item.name} {item.amount}
              <span className="text-slate-500"> · {ingredientState(item)}</span>
            </li>
          ))}
        </ul>
        <h4 className="mt-3 text-sm font-semibold">조리 순서</h4>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
          {recipe.steps.map((step, index) => (
            <li key={index}>{step}</li>
          ))}
        </ol>
        {recipe.tips && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm">💡 {recipe.tips}</p>}
      </details>
    </article>
  );
}

export default function RecipeList(props: Props) {
  const { recipes, loading, error, stale, onRetry, onAgain, onCancel } = props;
  const { saved, savingKey, saveError, onToggleSave } = props;
  if (!recipes && !loading && !error) return null;

  return (
    <section id="recipes" aria-labelledby="recipes-title" className="scroll-mt-4">
      <h2 id="recipes-title" className="mb-3 text-lg font-semibold">
        추천 레시피
      </h2>

      {error && (
        <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p>{error}</p>
          <button type="button" onClick={onRetry} className="mt-2 font-semibold underline">
            다시 시도
          </button>
        </div>
      )}

      {loading ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <p role="status" className="text-sm text-slate-600">
              레시피를 만들고 있어요… 1분 이상 걸릴 수 있어요.
            </p>
            <button type="button" onClick={onCancel} className="btn-secondary">
              취소
            </button>
          </div>
          <div aria-hidden className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <div key={index} className="animate-pulse space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
                <div className="h-5 w-2/3 rounded bg-slate-200" />
                <div className="h-4 w-full rounded bg-slate-200" />
                <div className="h-4 w-1/2 rounded bg-slate-200" />
                <div className="h-20 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        </>
      ) : (
        recipes && (
          <>
            {stale && (
              <p role="status" className="mb-3 text-sm text-amber-800">
                재료나 옵션이 바뀌었어요. 아래 결과는 바꾸기 전 기준이에요.
              </p>
            )}
            {recipes.length === 0 ? (
              <p role="status" className="text-sm text-slate-600">
                추천할 레시피를 찾지 못했어요. 재료를 추가해 보세요.
              </p>
            ) : (
              <div className="grid items-start gap-4 md:grid-cols-3">
                {recipes.map((recipe, index) => {
                  const key = recipeKey(recipe);
                  const isSaved = key in saved;
                  return (
                    <RecipeCard
                      key={`${index}-${recipe.title}`}
                      recipe={recipe}
                      action={
                        <button
                          type="button"
                          onClick={() => onToggleSave(recipe)}
                          disabled={savingKey !== null}
                          aria-pressed={isSaved}
                          aria-label={`${recipe.title} ${isSaved ? "저장 해제" : "저장"}`}
                          className="btn-secondary shrink-0 whitespace-nowrap"
                        >
                          {isSaved ? "♥ 저장됨" : "♡ 저장"}
                        </button>
                      }
                    />
                  );
                })}
              </div>
            )}
            {saveError && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {saveError}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <button type="button" onClick={onAgain} className="btn-secondary">
                다시 추천받기
              </button>
              <a href="#list-title" className="text-sm text-slate-600 underline">
                재료 수정하러 가기
              </a>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              AI가 만든 레시피예요. 알레르기·식이 제한과 재료 상태는 직접 확인하세요.
            </p>
          </>
        )
      )}
    </section>
  );
}
