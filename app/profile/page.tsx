"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import AppShell, { useAuth, type User } from "@/components/AppShell";

export default function Page() {
  return (
    <AppShell>
      <main className="mx-auto max-w-xl px-4 py-6">
        <h2 className="mb-4 text-xl font-semibold">내 프로필</h2>
        <Content />
      </main>
    </AppShell>
  );
}

function Content() {
  const { user, ready, openAuth } = useAuth();
  if (!ready) return <p role="status">불러오는 중…</p>;
  if (!user) {
    return (
      <button type="button" onClick={() => openAuth()} className="btn-primary">
        로그인하고 프로필 보기
      </button>
    );
  }
  return <ProfileForm key={user.email} user={user} />;
}

function ProfileForm({ user }: { user: User }) {
  const { setUser } = useAuth();
  const router = useRouter();
  const [nickname, setNickname] = useState(user.nickname);
  const [servings, setServings] = useState(user.defaultServings);
  const [excluded, setExcluded] = useState(user.excluded.join(", "));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function send(method: "PATCH" | "DELETE", body?: unknown) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/profile", {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) setUser(null);
      if (!res.ok) {
        setError(data?.error?.message ?? "처리하지 못했어요.");
        return null;
      }
      return data;
    } catch {
      setError("네트워크 연결을 확인해 주세요.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const data = await send("PATCH", { nickname, defaultServings: servings, excluded: excluded.split(/[,，]/) });
    if (!data) return;
    setUser(data);
    setExcluded(data.excluded.join(", "));
    setMessage("저장했어요.");
  }

  async function removeAccount() {
    if (!(await send("DELETE"))) return;
    setUser(null);
    router.push("/");
  }

  const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2";

  return (
    <>
      <form onSubmit={save} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
        <p className="text-slate-600">{user.email}</p>
        <label className="block">
          닉네임
          <input
            className={field}
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            required
            minLength={2}
            maxLength={20}
          />
        </label>
        <label className="block">
          기본 인원
          <select className={field} value={servings} onChange={(event) => setServings(Number(event.target.value))}>
            {[1, 2, 3, 4, 5, 6].map((count) => (
              <option key={count} value={count}>
                {count}인분
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          알레르기 · 제외 재료 (쉼표로 구분, 최대 20개)
          <input
            className={field}
            value={excluded}
            onChange={(event) => setExcluded(event.target.value)}
            placeholder="예: 땅콩, 새우"
          />
        </label>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <p role="status" className="text-emerald-800 empty:hidden">
          {message}
        </p>
        <button type="submit" disabled={busy} className="btn-primary">
          저장
        </button>
      </form>

      <section className="mt-6 rounded-2xl border border-red-200 bg-white p-5 text-sm">
        <h3 className="font-semibold text-red-800">계정 삭제</h3>
        <p className="mt-1 text-slate-600">계정, 프로필, 저장한 레시피가 모두 삭제되며 되돌릴 수 없어요.</p>
        {confirming ? (
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={removeAccount}
              disabled={busy}
              className="cursor-pointer rounded-lg bg-red-700 px-4 py-2 font-semibold text-white"
            >
              정말 삭제하기
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="btn-secondary">
              취소
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="btn-secondary mt-3">
            계정 삭제
          </button>
        )}
      </section>
    </>
  );
}
