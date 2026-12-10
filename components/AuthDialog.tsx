"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  onClose: () => void;
  /** 실패하면 오류 문구를 돌려준다. */
  onLoggedIn: () => Promise<string | null>;
};

export default function AuthDialog({ onClose, onLoggedIn }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/auth/${signup ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, ...(signup && { nickname }) }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) return setError(data?.error?.message ?? "처리하지 못했어요. 다시 시도해 주세요.");
      if (data?.needsConfirmation) {
        setSignup(false);
        setPassword("");
        return setNotice("인증 메일을 확인해 주세요. 메일의 링크를 누른 뒤 여기서 로그인하면 돼요.");
      }
      const failed = await onLoggedIn();
      if (failed) setError(failed);
    } catch {
      setError("네트워크 연결을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2";

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="auth-title"
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-2xl p-6 backdrop:bg-black/40"
    >
      <h2 id="auth-title" className="text-lg font-semibold">
        {signup ? "가입하기" : "로그인"}
      </h2>
      {notice && (
        <p role="status" className="mt-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          {notice}
        </p>
      )}
      <form onSubmit={submit} className="mt-3 space-y-3 text-sm">
        {signup && (
          <label className="block">
            닉네임
            <input
              className={field}
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              required
              minLength={2}
              maxLength={20}
              autoComplete="nickname"
            />
          </label>
        )}
        <label className="block">
          이메일
          <input
            className={field}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoComplete="email"
          />
        </label>
        <label className="block">
          비밀번호 {signup && <span className="text-slate-500">(영문+숫자 8자 이상)</span>}
          <input
            className={field}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={signup ? 8 : undefined}
            maxLength={72}
            autoComplete={signup ? "new-password" : "current-password"}
          />
        </label>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? "처리 중…" : signup ? "가입하기" : "로그인"}
        </button>
      </form>
      {signup && (
        <p className="mt-2 text-xs text-slate-500">
          이메일, 닉네임, (선택) 제외 재료와 저장한 레시피를 보관해요. 프로필에서 언제든 삭제할 수 있어요.
        </p>
      )}
      <div className="mt-4 flex justify-between text-sm">
        <button
          type="button"
          onClick={() => {
            setSignup(!signup);
            setError("");
          }}
          className="underline"
        >
          {signup ? "이미 계정이 있어요" : "계정 만들기"}
        </button>
        <button type="button" onClick={() => dialog.current?.close()} className="text-slate-600">
          닫기
        </button>
      </div>
    </dialog>
  );
}
