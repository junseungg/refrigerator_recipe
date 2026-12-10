"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import AppShell, { useAuth } from "@/components/AppShell";
import { RecipeCard } from "@/components/RecipeList";
import type { SavedRecipe } from "@/lib/saved-recipes";

type List = { recipes: SavedRecipe[]; total: number; page: number; pages: number };

export default function Page() {
  return (
    <AppShell>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <h2 className="mb-4 text-xl font-semibold">저장한 레시피</h2>
        <Content />
      </main>
    </AppShell>
  );
}

function Content() {
  const { user, ready, openAuth, setUser } = useAuth();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<List | null>(null);
  const [error, setError] = useState("");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const latest = useRef(0);
  const email = user?.email;

  const load = useCallback(async () => {
    if (!email) return setList(null);
    // 늦게 도착한 이전 검색 결과는 버린다.
    const turn = ++latest.current;
    try {
      const params = new URLSearchParams({ q: query, sort, page: String(page) });
      const res = await fetch(`/api/recipes?${params}`, { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (turn !== latest.current) return;
      if (res.status === 401) return setUser(null);
      if (!res.ok) return setError(data?.error?.message ?? "목록을 불러오지 못했어요.");
      setError("");
      setList(data);
    } catch {
      if (turn === latest.current) setError("네트워크 연결을 확인해 주세요.");
    }
  }, [email, query, sort, page, setUser]);

  useEffect(() => {
    const timer = setTimeout(load, 200);
    return () => clearTimeout(timer);
  }, [load]);

  async function remove(id: number) {
    setConfirmId(null);
    try {
      const res = await fetch(`/api/recipes/${id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) return setError("삭제하지 못했어요. 다시 시도해 주세요.");
      await load();
    } catch {
      setError("네트워크 연결을 확인해 주세요.");
    }
  }

  if (!ready) return <p role="status">불러오는 중…</p>;
  if (!user) {
    return (
      <button type="button" onClick={() => openAuth()} className="btn-primary">
        로그인하고 저장 목록 보기
      </button>
    );
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
          placeholder="제목이나 재료로 검색"
          aria-label="저장한 레시피 검색"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
        />
        <select
          value={sort}
          onChange={(event) => {
            setSort(event.target.value);
            setPage(1);
          }}
          aria-label="정렬"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2"
        >
          <option value="latest">최신순</option>
          <option value="name">이름순</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="mb-3 text-sm text-red-700">
          {error}{" "}
          <button type="button" onClick={load} className="font-semibold underline">
            다시 시도
          </button>
        </div>
      )}

      {!list ? (
        !error && <p role="status">불러오는 중…</p>
      ) : list.recipes.length === 0 ? (
        <p className="text-sm text-slate-600">
          {query ? "검색 결과가 없어요." : "아직 저장한 레시피가 없어요."}{" "}
          <Link href="/" className="underline">
            레시피 추천받기
          </Link>
        </p>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-600">총 {list.total}개</p>
          <div className="grid items-start gap-4 md:grid-cols-3">
            {list.recipes.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                action={
                  confirmId === recipe.id ? (
                    <span className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => remove(recipe.id)}
                        className="cursor-pointer rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold whitespace-nowrap text-white"
                      >
                        삭제 확인
                      </button>
                      <button type="button" onClick={() => setConfirmId(null)} className="btn-secondary whitespace-nowrap">
                        취소
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmId(recipe.id)}
                      aria-label={`${recipe.title} 삭제`}
                      className="btn-secondary shrink-0 whitespace-nowrap"
                    >
                      삭제
                    </button>
                  )
                }
              />
            ))}
          </div>
          {list.pages > 1 && (
            <nav className="mt-4 flex items-center justify-center gap-3 text-sm" aria-label="페이지">
              <button type="button" onClick={() => setPage(list.page - 1)} disabled={list.page <= 1} className="btn-secondary">
                이전
              </button>
              {list.page} / {list.pages}
              <button
                type="button"
                onClick={() => setPage(list.page + 1)}
                disabled={list.page >= list.pages}
                className="btn-secondary"
              >
                다음
              </button>
            </nav>
          )}
        </>
      )}
    </>
  );
}
