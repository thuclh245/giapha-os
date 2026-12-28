"use client";
import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { valid } from "./ngay";
import s from "./NgayDuong.module.css";

function parseInput(text: string) {
  const day = text.split("/").reverse().join("-");
  return /^\d{2}\/\d{2}\/\d{4}$/.test(text) && valid(day) ? day : "";
}

interface Props {
  value: string;
  onChange: (iso: string) => void;
  readOnly?: boolean;
  field?: boolean;
}

export default function NgayDuong({ value, onChange, readOnly, field }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value.split("-").reverse().join("/");
  const iso = parseInput(text);
  const ok = !!iso;

  function commit() {
    if (ok && !readOnly && draft !== null) {
      setDraft(null);
      onChange(iso);
    }
  }

  return (
    <div className={s.box} data-field={field || undefined}>
      <div className={s.row}>
        <input
          type="text"
          aria-label="Ngày dương lịch, ngày/tháng/năm"
          aria-invalid={!ok}
          placeholder="01/02/2027"
          required
          readOnly={readOnly}
          value={text}
          onChange={(e) => {
            const next = e.target.value;
            setDraft(next);
            if (field) onChange(parseInput(next));
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
        />
        {!readOnly && (
          <div className={s.picker}>
            <CalendarDays aria-hidden />
            <input
              aria-label="Chọn trên lịch"
              type="date"
              min="1000-01-01"
              max="9999-12-31"
              value={value}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker?.();
                } catch {
                  // Trình duyệt có thể chỉ cho mở bằng thao tác mặc định.
                }
              }}
              onChange={(e) => {
                if (valid(e.target.value)) {
                  setDraft(null);
                  onChange(e.target.value);
                }
              }}
            />
          </div>
        )}
      </div>
      {!ok && <p role="alert">Nhập ngày hợp lệ, ví dụ 01/02/2027.</p>}
    </div>
  );
}
