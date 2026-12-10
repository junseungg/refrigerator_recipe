"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  previewUrl: string | null;
  analyzing: boolean;
  error: string | null;
  onSelect: (file: File) => void;
  onRemove: () => void;
  onAnalyze: () => void;
};

export default function ImageUploader(props: Props) {
  const { previewUrl, analyzing, error, onSelect, onRemove, onAnalyze } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  // 드롭존 밖에 파일을 놓아도 브라우저가 사진을 열어버리지 않게 한다.
  useEffect(() => {
    const prevent = (event: DragEvent) => event.preventDefault();
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);

  const pick = () => inputRef.current?.click();

  return (
    <section aria-labelledby="upload-title" className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 id="upload-title" className="mb-3 text-lg font-semibold">
        1. 냉장고 사진
      </h2>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files[0];
          if (file) onSelect(file);
        }}
        className={`rounded-xl border-2 border-dashed p-3 ${
          dragging ? "border-emerald-600 bg-emerald-50" : "border-slate-300"
        }`}
      >
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt="업로드한 냉장고 사진 미리보기"
            className="mx-auto max-h-80 rounded-lg object-contain"
          />
        ) : (
          <button
            type="button"
            onClick={pick}
            className="flex min-h-56 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg text-slate-600"
          >
            <span aria-hidden className="text-4xl">
              📷
            </span>
            <span className="font-medium">냉장고 사진을 끌어다 놓거나 클릭해서 선택</span>
            <span className="text-sm">JPEG · PNG · WebP, 최대 10MB</span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // 같은 파일을 다시 고를 수 있게
          if (file) onSelect(file);
        }}
      />

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {previewUrl && (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={pick} className="btn-secondary">
            다시 선택
          </button>
          <button type="button" onClick={onRemove} className="btn-secondary">
            삭제
          </button>
        </div>
      )}

      <button type="button" onClick={onAnalyze} disabled={!previewUrl || analyzing} className="btn-primary mt-3 w-full">
        {analyzing && (
          <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
        )}
        {analyzing ? "재료를 찾고 있어요…" : "재료 인식하기"}
      </button>
      <p className="mt-2 text-xs text-slate-500">
        사진은 재료 분석을 위해 외부 AI 서비스(OpenRouter)로 전송되며, 이 앱 서버에는 저장하지 않아요. 분석은 보통 수십 초
        걸릴 수 있어요.
      </p>
    </section>
  );
}
