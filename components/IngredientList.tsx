"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_INGREDIENTS, MAX_NAME_LENGTH, cleanName, nameKey } from "@/lib/ingredients";

export type Ingredient = { id: string; name: string; source: "ai" | "manual" };

type Props = {
  items: Ingredient[];
  setItems: React.Dispatch<React.SetStateAction<Ingredient[]>>;
};

type Removed = { item: Ingredient; index: number }[];

export default function IngredientList({ items, setItems }: Props) {
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  // 삭제 기록은 쌓아 두고 최근 것부터 되돌린다.
  const [history, setHistory] = useState<Removed[]>([]);
  // 편집 중인 항목과 편집 전 출처. 늦게 도착한 blur 를 걸러내려고 ref 로 둔다.
  const editing = useRef<{ id: string; source: Ingredient["source"] } | null>(null);
  const removed = history.at(-1);

  useEffect(() => {
    if (history.length === 0) return;
    const timer = setTimeout(() => setHistory([]), 5000);
    return () => clearTimeout(timer);
  }, [history]);

  function add() {
    const names = draft.split(/[,，]/).map(cleanName).filter(Boolean);
    if (names.length === 0) return;
    const keys = new Set(items.map((item) => nameKey(item.name)));
    const added: Ingredient[] = [];
    const messages: string[] = [];
    for (const name of names) {
      if (name.length > MAX_NAME_LENGTH) messages.push(`이름은 ${MAX_NAME_LENGTH}자까지예요: ${name.slice(0, 10)}…`);
      else if (keys.has(nameKey(name))) messages.push(`이미 있는 재료예요: ${name}`);
      else if (items.length + added.length >= MAX_INGREDIENTS) {
        messages.push(`재료는 ${MAX_INGREDIENTS}개까지 추가할 수 있어요.`);
        break;
      } else {
        keys.add(nameKey(name));
        added.push({ id: crypto.randomUUID(), name, source: "manual" });
      }
    }
    setItems([...items, ...added]);
    setDraft("");
    setNotice(messages.join(" · "));
  }

  /** 편집을 끝내고 반영된 목록을 돌려준다. save 가 false 면 취소한다. */
  function closeEdit(save: boolean): Ingredient[] {
    const current = editing.current;
    if (!current) return items;
    editing.current = null;
    setEditingId(null);

    const target = items.find((item) => item.id === current.id);
    let name = save && target ? cleanName(editValue) : target?.name;
    if (save && !name) {
      setNotice("재료 이름은 비워 둘 수 없어요.");
      name = target?.name;
    } else if (save && name && items.some((item) => item.id !== current.id && nameKey(item.name) === nameKey(name!))) {
      setNotice(`이미 있는 재료예요: ${name}`);
      name = target?.name;
    }
    // 실제로 고친 항목만 직접 입력으로 남겨, 다시 인식해도 유지한다.
    return items.map((item) =>
      item.id === current.id
        ? { ...item, name: name ?? item.name, source: name === item.name ? current.source : "manual" }
        : item,
    );
  }

  function startEdit(item: Ingredient) {
    setNotice("");
    const next = closeEdit(true); // 다른 항목을 편집 중이었다면 먼저 저장
    editing.current = { id: item.id, source: item.source };
    setEditingId(item.id);
    setEditValue(item.name);
    // 편집하는 동안 도착한 인식 결과가 이 항목을 지우지 않도록 잠시 직접 입력으로 표시한다.
    setItems(next.map((other) => (other.id === item.id ? { ...other, source: "manual" } : other)));
  }

  function finishEdit(id: string, save: boolean) {
    if (editing.current?.id !== id) return;
    setItems(closeEdit(save));
  }

  function remove(id: string) {
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) return;
    let item = items[index];
    if (editing.current?.id === id) {
      item = { ...item, source: editing.current.source };
      editing.current = null;
      setEditingId(null);
    }
    setHistory([...history, [{ item, index }]]);
    setItems(items.filter((other) => other.id !== id));
  }

  /** 인식으로 얻은 항목만 지운다. 직접 추가·수정한 재료는 남긴다. */
  function clearRecognized() {
    const batch = items.flatMap((item, index) => (item.source === "ai" ? [{ item, index }] : []));
    if (batch.length === 0) return;
    setHistory([...history, batch]);
    setItems(items.filter((item) => item.source !== "ai"));
    setNotice("");
  }

  function undo() {
    if (!removed) return;
    const next = [...items];
    for (const { item, index } of removed) {
      if (next.some((other) => nameKey(other.name) === nameKey(item.name))) continue;
      if (next.length >= MAX_INGREDIENTS) {
        setNotice(`재료는 ${MAX_INGREDIENTS}개까지예요.`);
        break;
      }
      next.splice(index, 0, item);
    }
    setItems(next);
    setHistory(history.slice(0, -1));
  }

  return (
    <div>
      {items.length > 0 && (
        <ul className="mb-3 flex flex-wrap gap-2" aria-label="재료 목록">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 py-1 pr-1 pl-3 text-sm"
            >
              {editingId === item.id ? (
                <input
                  autoFocus
                  value={editValue}
                  maxLength={MAX_NAME_LENGTH}
                  aria-label={`${item.name} 이름 수정`}
                  onChange={(event) => setEditValue(event.target.value)}
                  onBlur={() => finishEdit(item.id, true)}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return; // 한글 조합 중
                    if (event.key === "Enter") finishEdit(item.id, true);
                    if (event.key === "Escape") finishEdit(item.id, false);
                  }}
                  className="w-32 rounded bg-white px-2 py-0.5"
                />
              ) : (
                <>
                  <span onDoubleClick={() => startEdit(item)}>{item.name}</span>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => startEdit(item)}
                    aria-label={`${item.name} 수정`}
                    className="chip-btn"
                  >
                    ✎
                  </button>
                </>
              )}
              {/* mousedown 기본 동작을 막아야 편집 중 blur 로 버튼이 움직여 클릭이 빗나가지 않는다. */}
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => remove(item.id)}
                aria-label={`${item.name} 삭제`}
                className="chip-btn"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
        className="flex gap-2"
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="재료 추가 (쉼표로 여러 개)"
          aria-label="추가할 재료"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2"
        />
        <button type="submit" className="btn-secondary">
          추가
        </button>
      </form>

      <p role="status" className="mt-2 min-h-5 text-sm text-amber-800">
        {notice}
      </p>

      {items.some((item) => item.source === "ai") && (
        <button type="button" onClick={clearRecognized}className="text-sm text-slate-600 underline">
          인식 결과 초기화
        </button>
      )}

      {removed && (
        <div
          role="status"
          className="fixed bottom-28 left-1/2 z-20 flex -translate-x-1/2 items-center gap-4 rounded-lg bg-slate-900 px-4 py-2 text-sm whitespace-nowrap text-white shadow-lg"
        >
          {removed.length === 1 ? `'${removed[0].item.name}' 삭제됨` : `재료 ${removed.length}개 삭제됨`}
          <button type="button" onClick={undo} className="font-semibold text-emerald-300">
            실행 취소
          </button>
        </div>
      )}
    </div>
  );
}
