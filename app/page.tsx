"use client";

import { useEffect, useRef, useState } from "react";
import AppShell, { useAuth } from "@/components/AppShell";
import ImageUploader from "@/components/ImageUploader";
import IngredientList, { type Ingredient } from "@/components/IngredientList";
import RecipeList, { recipeKey } from "@/components/RecipeList";
import RecipeOptions, { DEFAULT_OPTIONS, type OptionForm } from "@/components/RecipeOptions";
import { resizeToJpeg, validateImageFile } from "@/lib/image";
import { MAX_INGREDIENTS, nameKey } from "@/lib/ingredients";
import { MAX_AVOID_TITLES, type Recipe } from "@/lib/recipes";

export default function Page() {
  return (
    <AppShell>
      <Home />
    </AppShell>
  );
}

function Home() {
  const { user, openAuth } = useAuth();
  const [saved, setSaved] = useState<Record<string, number>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** 현재 레시피를 만들 때 쓴 재료 */
  const sourceIngredients = useRef<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [emptyResult, setEmptyResult] = useState(false);
  const [items, setItems] = useState<Ingredient[]>([]);
  const request = useRef<AbortController | null>(null);

  const [options, setOptions] = useState<OptionForm>(DEFAULT_OPTIONS);
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [recipeError, setRecipeError] = useState<string | null>(null);
  const [cooking, setCooking] = useState(false);
  /** 현재 결과를 만든 재료·옵션. 바뀌면 안내를 띄운다. */
  const [basedOn, setBasedOn] = useState("");
  const recipeRequest = useRef<AbortController | null>(null);
  const seenTitles = useRef<string[]>([]);
  const lastAgain = useRef(false);

  const inputKey = JSON.stringify([items.map((item) => item.name), options]);

  // 로그인하면 프로필의 인원·제외 재료를 옵션 기본값으로 넣고, 로그아웃하면 되돌린다.
  const email = user?.email;
  const wasLoggedIn = useRef(false);
  useEffect(() => {
    if (user) {
      setOptions((current) => ({
        ...current,
        servings: user.defaultServings,
        exclude: user.excluded.join(", ") || current.exclude,
      }));
    } else if (wasLoggedIn.current) {
      setOptions(DEFAULT_OPTIONS);
      setSaved({});
    }
    wasLoggedIn.current = Boolean(user);
    // 계정이 바뀔 때만 적용한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  /** 저장 토글. 로그인이 필요하면 로그인 뒤에 이어서 저장한다. */
  async function toggleSave(recipe: Recipe) {
    const key = recipeKey(recipe);
    const id = saved[key];
    setSaveError(null);
    setSavingKey(key);
    try {
      const res = id
        ? await fetch(`/api/recipes/${id}`, { method: "DELETE" })
        : await fetch("/api/recipes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ recipe, sourceIngredients: sourceIngredients.current }),
          });
      if (res.status === 401) return openAuth(() => void toggleSave(recipe));
      const data = await res.json().catch(() => null);
      // 이미 지워진 항목(404)은 해제된 것으로 본다.
      if (!res.ok && !(id && res.status === 404)) {
        return setSaveError(data?.error?.message ?? "저장하지 못했어요. 다시 시도해 주세요.");
      }
      setSaved((current) => {
        const next = { ...current };
        if (id) delete next[key];
        else next[key] = data.id;
        return next;
      });
    } catch {
      setSaveError("네트워크 연결을 확인해 주세요.");
    } finally {
      setSavingKey(null);
    }
  }

  async function recommend(again: boolean) {
    if (items.length === 0 || recipeRequest.current) return;
    const controller = new AbortController();
    recipeRequest.current = controller;
    lastAgain.current = again;
    const timeout = setTimeout(() => controller.abort("timeout"), 120_000);
    setCooking(true);
    setRecipeError(null);
    requestAnimationFrame(() => document.getElementById("recipes")?.scrollIntoView({ behavior: "smooth" }));

    try {
      const res = await fetch("/api/recommend-recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredients: items.map((item) => item.name),
          options: {
            servings: options.servings,
            difficulty: options.difficulty || undefined,
            maxMinutes: options.maxMinutes || undefined,
            exclude: options.exclude.split(/[,，]/),
          },
          // "다시 추천받기"일 때만 이전 요리를 피한다.
          avoidTitles: again ? seenTitles.current : [],
        }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      if (controller.signal.aborted) throw new Error("aborted");
      if (!res.ok || !Array.isArray(data?.recipes)) {
        setRecipeError(data?.error?.message ?? "AI 서버에서 오류가 났어요. 다시 시도해 주세요.");
        return;
      }
      const found: Recipe[] = data.recipes;
      const titles = found.map((recipe) => recipe.title);
      seenTitles.current = [...(again ? seenTitles.current : []), ...titles].slice(-MAX_AVOID_TITLES);
      setRecipes(found);
      setBasedOn(inputKey);
      setSaveError(null);
      sourceIngredients.current = items.map((item) => item.name);
    } catch {
      const reason = controller.signal.reason;
      if (reason === "cancel") return; // 사용자가 직접 취소
      setRecipeError(
        reason === "timeout"
          ? "시간이 너무 오래 걸렸어요. 다시 시도해 주세요."
          : "네트워크 연결을 확인하고 다시 시도해 주세요.",
      );
    } finally {
      clearTimeout(timeout);
      recipeRequest.current = null;
      setCooking(false);
    }
  }

  useEffect(() => {
    if (!file) return setPreviewUrl(null);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  /** 사진이 바뀌면 진행 중인 분석과 이전 안내를 지운다. */
  function resetAnalysis() {
    request.current?.abort();
    request.current = null;
    setAnalyzing(false);
    setApiError(null);
    setEmptyResult(false);
  }

  function selectFile(next: File) {
    const error = validateImageFile(next);
    setFileError(error);
    if (error) return;
    resetAnalysis();
    setFile(next);
  }

  function removeFile() {
    resetAnalysis();
    setFileError(null);
    setFile(null);
  }

  async function analyze() {
    if (!file || analyzing) return;
    resetAnalysis();
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort("timeout"), 120_000);
    setAnalyzing(true);

    try {
      let image: string;
      try {
        image = await resizeToJpeg(file);
      } catch {
        setFileError("이미지를 읽을 수 없어요. 다른 사진을 선택해 주세요.");
        return;
      }
      if (controller.signal.aborted) return;

      const res = await fetch("/api/analyze-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!res.ok || !Array.isArray(data?.ingredients)) {
        setApiError(data?.error?.message ?? "분석 서버에서 오류가 났어요. 다시 시도해 주세요.");
        return;
      }

      const found: string[] = data.ingredients;
      setEmptyResult(found.length === 0);
      if (found.length === 0) return;
      // 직접 추가·수정(편집 중 포함)한 재료는 남기고, 이전 AI 인식 결과만 새 결과로 바꾼다.
      // 다시 인식된 항목은 id 와 위치를 유지해 화면의 편집 상태가 끊기지 않게 한다.
      setItems((current) => {
        const foundKeys = new Set(found.map(nameKey));
        const kept = current.filter((item) => item.source === "manual" || foundKeys.has(nameKey(item.name)));
        const keptKeys = new Set(kept.map((item) => nameKey(item.name)));
        const added = found
          .filter((name) => !keptKeys.has(nameKey(name)))
          .map((name): Ingredient => ({ id: crypto.randomUUID(), name, source: "ai" }));
        return [...kept, ...added].slice(0, MAX_INGREDIENTS);
      });
    } catch {
      // 사진 교체로 취소된 요청은 조용히 무시한다.
      if (request.current !== controller) return;
      setApiError(
        controller.signal.reason === "timeout"
          ? "분석 시간이 너무 오래 걸렸어요. 다시 시도해 주세요."
          : "네트워크 연결을 확인하고 다시 시도해 주세요.",
      );
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setAnalyzing(false);
      }
    }
  }

  return (
    <>
      <main className="mx-auto grid max-w-5xl items-start gap-4 px-4 pt-4 pb-40 lg:grid-cols-2">
        <ImageUploader
          previewUrl={previewUrl}
          analyzing={analyzing}
          error={fileError}
          onSelect={selectFile}
          onRemove={removeFile}
          onAnalyze={analyze}
        />

        <section aria-labelledby="list-title" className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 id="list-title" className="mb-3 text-lg font-semibold">
            2. 재료 목록 {items.length > 0 && <span className="text-emerald-700">({items.length})</span>}
          </h2>

          {apiError && (
            <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <p>{apiError}</p>
              <button type="button" onClick={analyze} className="mt-2 font-semibold underline">
                다시 시도
              </button>
            </div>
          )}

          <p role="status" className="mb-3 text-sm text-slate-600 empty:hidden">
            {analyzing
              ? "재료를 찾고 있어요…"
              : emptyResult
                ? "재료를 찾지 못했어요. 직접 추가해 주세요."
                : items.length === 0 && !apiError
                  ? "사진을 올려 재료를 인식하거나 직접 추가해 보세요."
                  : ""}
          </p>

          <IngredientList items={items} setItems={setItems} />
        </section>

        <div className="space-y-4 lg:col-span-2">
          <RecipeOptions value={options} onChange={setOptions} />
          <RecipeList
            recipes={recipes}
            loading={cooking}
            error={recipeError}
            stale={recipes !== null && basedOn !== inputKey}
            onRetry={() => recommend(lastAgain.current)}
            onAgain={() => recommend(true)}
            onCancel={() => recipeRequest.current?.abort("cancel")}
            saved={saved}
            savingKey={savingKey}
            saveError={saveError}
            onToggleSave={toggleSave}
          />
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 px-4 py-3">
        <div className="mx-auto max-w-5xl text-center">
          <button
            type="button"
            onClick={() => recommend(false)}
            disabled={items.length === 0 || cooking}
            aria-describedby="cta-note"
            className="btn-primary w-full lg:w-96"
          >
            {cooking ? "레시피를 만들고 있어요…" : "이 재료로 레시피 추천받기"}
          </button>
          <p id="cta-note" className="mt-1 text-xs text-slate-600">
            {items.length === 0 ? "재료를 하나 이상 추가해 주세요." : `재료 ${items.length}개로 추천해요.`}
          </p>
        </div>
      </div>
    </>
  );
}
