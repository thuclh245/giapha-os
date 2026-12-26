"use client";

import { X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

/** Hộp thoại chung. Chỉ dựng khi cần mở; đóng bằng ×, Esc hoặc bấm ra ngoài. */
export default function HopThoai({
  ten,
  dong,
  ban,
  rong,
  nut,
  children,
}: {
  ten: string;
  dong: () => void;
  /** Đang lưu: không cho đóng giữa chừng. */
  ban?: boolean;
  /** Bề rộng tối đa, ví dụ "60rem". */
  rong?: string;
  /** Nút phụ cạnh dấu ×. */
  nut?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const nhan = useRef(false);
  useEffect(() => {
    const hop = ref.current!;
    const truoc = document.activeElement as HTMLElement | null;
    const cuon = document.body.style.overflow;
    if (!hop.open) hop.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = cuon;
      hop.close();
      truoc?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="hop-thoai"
      aria-labelledby={id}
      style={rong ? ({ "--rong": rong } as React.CSSProperties) : undefined}
      onCancel={(e) => {
        // Hủy chọn tệp cũng phát "cancel" và nổi bọt lên đây.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!ban) dong();
      }}
      // Kéo bôi chữ từ trong ô ra ngoài không được tính là bấm ra ngoài.
      onPointerDown={(e) => {
        nhan.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (nhan.current && e.target === e.currentTarget && !ban) dong();
      }}
    >
      <div className="dau-hop">
        <h2 id={id}>{ten}</h2>
        {nut}
        <button
          type="button"
          className="nut-dong"
          aria-label="Đóng"
          disabled={ban}
          onClick={dong}
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <div className="than-hop">{children}</div>
    </dialog>
  );
}

type Hoi = { ten: string; noi?: string; nut?: string; chiBao?: boolean };

/**
 * Thay cho confirm() và alert() của trình duyệt.
 * const [hoi, hop] = useXacNhan(); if (!(await hoi({ ten: "Xóa ảnh này?", nut: "Xóa" }))) return;
 */
export function useXacNhan() {
  const [cau, setCau] = useState<Hoi | null>(null);
  const tra = useRef<((dongY: boolean) => void) | null>(null);
  const hoi = useCallback((c: Hoi) => {
    tra.current?.(false);
    setCau(c);
    return new Promise<boolean>((xong) => {
      tra.current = xong;
    });
  }, []);
  const xong = (dongY: boolean) => {
    tra.current?.(dongY);
    tra.current = null;
    setCau(null);
  };
  useEffect(() => () => tra.current?.(false), []);
  const hop = cau && (
    <HopThoai ten={cau.ten} dong={() => xong(false)} rong="28rem">
      {cau.noi && <p>{cau.noi}</p>}
      <div className="hang-nut">
        {!cau.chiBao && (
          <button type="button" className="nut" onClick={() => xong(false)}>
            Không
          </button>
        )}
        <button type="button" className="nut chinh" onClick={() => xong(true)}>
          {cau.nut ?? "Đồng ý"}
        </button>
      </div>
    </HopThoai>
  );
  return [hoi, hop] as const;
}
