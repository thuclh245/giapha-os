import { useEffect, useId, useRef, useState } from "react";
import { ten, type Loai } from "./loc";
import s from "./tree.module.css";

export default function BoLoc({
  from,
  branch,
  branches,
  depth,
  max,
  mot = false,
  types,
  selected,
  onTypeChange,
  navigate,
  level,
}: {
  from?: string;
  branch?: number;
  branches: number[];
  depth: number;
  max: number;
  /** Danh sách xem đúng một đời, 0 là mọi đời. Cây xem từ đời 1 tới đời đã chọn. */
  mot?: boolean;
  types: Loai[];
  selected: Set<Loai>;
  onTypeChange?: () => void;
  navigate: (n: number) => void;
  level: (n: number) => void;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [shown, show] = useState(false);
  useEffect(() => {
    if (!shown) return;
    function outside(e: Event) {
      const target = e.target as Node;
      if (!button.current?.contains(target) && !panel.current?.contains(target))
        show(false);
    }
    function drag(e: PointerEvent) {
      if (e.buttons && e.pointerType === "mouse") outside(e);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        show(false);
        button.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("pointermove", drag, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("pointermove", drag, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [shown]);

  function choose(type?: Loai) {
    const next = new Set(selected);
    if (type && !next.delete(type)) next.add(type);
    const url = new URL(location.href);
    if (mot && (url.searchParams.has("id") || url.searchParams.has("rootId"))) {
      url.searchParams.delete("id");
      url.searchParams.delete("rootId");
      url.searchParams.set("doi", String(depth));
    }
    if (type && next.size && next.size < types.length)
      url.searchParams.set("hien", types.filter((t) => next.has(t)).join(","));
    else url.searchParams.delete("hien");
    history.pushState(null, "", url);
    onTypeChange?.();
  }
  const scope = (n = 0) => (n ? "Chi " + n : "Cả họ");
  const summary = [
    from ? "Từ " + from : scope(branch),
    !depth ? "mọi đời" : mot || depth === 1 ? "Đời " + depth : "Đời 1–" + depth,
    ...Array.from(selected, (t) => ten[t]),
  ].join(" · ");
  return (
    <div className={s.filter}>
      <button
        ref={button}
        aria-expanded={shown}
        aria-controls={id}
        aria-label={"Lọc, đang xem " + summary}
        title={summary}
        data-on={!!(from || branch || selected.size)}
        onClick={() => show(!shown)}
      >
        Lọc
      </button>
      <div id={id} ref={panel} hidden={!shown} className={s.panel}>
        <div role="group" aria-label="Xem">
          <span>Xem</span>
          <div>
            {[0, ...branches].map((n) => (
              <button
                key={n}
                aria-pressed={!from && (branch ?? 0) === n}
                onClick={() => navigate(n)}
              >
                {scope(n)}
              </button>
            ))}
          </div>
        </div>
        <div role="group" aria-label={mot ? "Đời" : "Đến đời"}>
          <span>{mot ? "Đời" : "Đến đời"}</span>
          <div>
            {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                aria-label={"Đời " + n}
                data-on={!mot && n <= depth}
                aria-pressed={n === depth}
                onClick={() => level(n)}
              >
                {n}
              </button>
            ))}
            {mot && (
              <button aria-pressed={!depth} onClick={() => level(0)}>
                Tất cả
              </button>
            )}
          </div>
        </div>
        <div role="group" aria-label="Ai">
          <span>Ai</span>
          <div>
            <button aria-pressed={!selected.size} onClick={() => choose()}>
              Mọi người
            </button>
            {types.map((t) => (
              <button
                key={t}
                aria-pressed={selected.has(t)}
                onClick={() => choose(t)}
              >
                {ten[t]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
