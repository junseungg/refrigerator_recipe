"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import AuthDialog from "./AuthDialog";

export type User = { email: string; nickname: string; defaultServings: number; excluded: string[] };

type Auth = {
  user: User | null;
  /** 로그인 여부 확인이 끝났는지 */
  ready: boolean;
  setUser: (user: User | null) => void;
  /** 로그인 창을 연다. 로그인에 성공하면 afterLogin 을 실행한다. */
  openAuth: (afterLogin?: () => void) => void;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AppShell 안에서만 사용할 수 있어요.");
  return auth;
}

async function fetchUser(): Promise<User | null> {
  try {
    const res = await fetch("/api/profile", { cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const pending = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    fetchUser().then((next) => {
      setUser(next);
      setReady(true);
    });
    const result = new URLSearchParams(window.location.search).get("auth");
    if (result) {
      setNotice(
        result === "confirmed"
          ? "이메일 인증이 완료됐어요."
          : "인증 링크를 처리하지 못했어요. 이미 인증됐다면 로그인해 주세요.",
      );
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const openAuth = useCallback((afterLogin?: () => void) => {
    pending.current = afterLogin;
    setDialogOpen(true);
  }, []);

  async function onLoggedIn() {
    const next = await fetchUser();
    if (!next) return "로그인 정보를 불러오지 못했어요. 새로고침해 주세요.";
    setUser(next);
    setDialogOpen(false);
    setNotice("");
    pending.current?.();
    pending.current = undefined;
    return null;
  }

  async function logout() {
    setMenuOpen(false);
    await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, ready, setUser, openAuth }}>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-4">
          <h1 className="text-lg font-bold sm:text-xl">
            <Link href="/">🥬 냉장고 레시피 추천기</Link>
          </h1>
          {!ready ? (
            <div className="h-9 w-9" />
          ) : user ? (
            <div className="relative" onKeyDown={(event) => event.key === "Escape" && setMenuOpen(false)}>
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-expanded={menuOpen}
                aria-label={`${user.nickname} 메뉴`}
                className="size-9 cursor-pointer rounded-full bg-emerald-700 font-semibold text-white"
              >
                {user.nickname.slice(0, 1)}
              </button>
              {menuOpen && (
                <nav className="absolute right-0 z-30 mt-2 w-44 rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg">
                  <p className="truncate px-4 py-2 text-slate-500">{user.nickname}</p>
                  <Link href="/profile" className="block px-4 py-2 hover:bg-slate-100">
                    내 프로필
                  </Link>
                  <Link href="/saved" className="block px-4 py-2 hover:bg-slate-100">
                    저장한 레시피
                  </Link>
                  <button type="button" onClick={logout} className="block w-full px-4 py-2 text-left hover:bg-slate-100">
                    로그아웃
                  </button>
                </nav>
              )}
            </div>
          ) : (
            <button type="button" onClick={() => openAuth()} className="btn-secondary shrink-0">
              로그인/가입
            </button>
          )}
        </div>
      </header>
      {notice && (
        <p role="status" className="bg-emerald-50 px-4 py-2 text-center text-sm text-emerald-900">
          {notice}
        </p>
      )}
      {children}
      {dialogOpen && <AuthDialog onClose={() => setDialogOpen(false)} onLoggedIn={onLoggedIn} />}
    </AuthContext.Provider>
  );
}
