"use client";

import { Check, ClipboardCopy } from "lucide-react";
import { useState } from "react";

export default function CopyButton({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy text: ", err);
      setError("Chưa sao chép được. Hãy chọn và chép mã bên dưới.");
      setTimeout(() => setError(null), 3000);
    }
  };

  return (
    <div className="w-full">
      <button onClick={handleCopy} className="nut chinh" aria-live="polite">
        {copied ? <Check aria-hidden /> : <ClipboardCopy aria-hidden />}
        {copied ? "Đã sao chép" : "Chép mã"}
      </button>
      {error && (
        <p role="alert" className="loi mt-2">
          {error}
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
        className="max-h-80 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-2xl bg-(--primary) p-4 text-base text-(--lua-the)"
      >
        <code>{content}</code>
      </pre>
    </div>
  );
}
