"use client";

import { MotionConfig, AnimatePresence, motion } from "framer-motion";
import { toPng } from "html-to-image";
import { AlertCircle, Download, Loader2, X } from "lucide-react";
import { useState } from "react";

export default function ExportButton() {
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    try {
      setIsExporting(true);
      setError(null);

      // Add a small delay to allow UI to update (close menu) before capturing
      await new Promise((resolve) => setTimeout(resolve, 100));

      const element = document.getElementById("export-container");
      if (!element) throw new Error("Không tìm thấy vùng dữ liệu để xuất.");

      element.classList.add("exporting");

      const exportOptions = {
        cacheBust: true,
        backgroundColor: getComputedStyle(element)
          .getPropertyValue("--neutral")
          .trim(),
        pixelRatio: 2,
        width: element.scrollWidth,
        height: element.scrollHeight,
        style: {
          transform: "scale(1)",
          transformOrigin: "top left",
          width: `${element.scrollWidth}px`,
          height: `${element.scrollHeight}px`,
        },
      };

      const url = await toPng(element, exportOptions);
      const a = document.createElement("a");
      a.href = url;
      a.download = `giapha-sodo-${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" })}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.error("Export error:", err);
      setError("Đã xảy ra lỗi khi xuất file. Vui lòng thử lại.");
      setTimeout(() => setError(null), 5000);
    } finally {
      const element = document.getElementById("export-container");
      if (element) {
        element.classList.remove("exporting");
      }
      setIsExporting(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative">
        <button
          onClick={handleExport}
          disabled={isExporting}
          className="flex items-center gap-2 px-4 h-10 rounded-full font-semibold text-base shadow-sm border border-border bg-surface text-secondary hover:text-primary hover:shadow-md transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isExporting ? (
            <Loader2 className="size-4 shrink-0 animate-spin" />
          ) : (
            <Download className="size-4 shrink-0" />
          )}
          <span className="hidden sm:inline tracking-wide min-w-max">
            {isExporting ? "Đang lưu…" : "Lưu ảnh"}
          </span>
        </button>

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -10 }}
              className="absolute top-full right-0 mt-2 w-64 p-3 bg-neutral border border-border rounded-lg shadow-lg z-50 flex flex-col gap-1"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-(--son) mt-0.5 shrink-0" />
                  <span className="text-base font-medium text-(--son) leading-snug">
                    {error}
                  </span>
                </div>
                <button
                  onClick={() => setError(null)}
                  className="text-(--son) hover:text-(--son) transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
