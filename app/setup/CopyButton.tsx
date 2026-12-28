"use client";

import { Check, ClipboardCopy } from "lucide-react";
import { useEffect, useState } from "react";

export default function CopyButton({ content }: { content: string }) {
  const [status, setStatus] = useState<"idle" | "busy" | "copied" | "error">("idle");
  const copied = status === "copied";
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    setStatus("busy");
    try {
      await navigator.clipboard.writeText(content);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  };

  return (
    <div className="w-full">
      <button
        onClick={handleCopy}
        disabled={status === "busy"}
        className="nut chinh"
        aria-live="polite"
      >
        {copied ? <Check aria-hidden /> : <ClipboardCopy aria-hidden />}
        {copied ? "Đã sao chép" : status === "busy" ? "Đang chép…" : "Chép mã"}
      </button>
      {status === "error" && (
        <p role="alert" className="loi mt-2">
          Không sao chép được. Hãy chọn và chép mã bên dưới.
        </p>
      )}
    </div>
  );
}

export function KhoiMa({ content }: { content: string }) {
  return (
    <div className="mt-3 space-y-3">
      <CopyButton content={content} />
      <pre
        tabIndex={0}
        className="max-h-80 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-2xl border border-(--lua-vien) bg-(--lua-nen) p-4 text-base text-(--primary)"
      >
        <code>{content}</code>
      </pre>
    </div>
  );
}
