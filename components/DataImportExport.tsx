"use client";

import { exportData, importData } from "@/app/actions/data";
import { Person } from "@/types";
import HopThoai, { useXacNhan } from "./chung/HopThoai";
import { useEffect, useRef, useState } from "react";
import PersonSelector from "./PersonSelector";

function loiSaoLuu(message: string) {
  if (message.includes("admin")) return "Chỉ người quản lý mới có quyền này.";
  if (message.startsWith("Lỗi tải dữ liệu"))
    return "Chưa tải được dữ liệu gia phả.";
  return message;
}

export default function DataImportExport() {
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importStatus, setImportStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [hoi, hop] = useXacNhan();
  const [pending, setPending] = useState<{
    name: string;
    current: number;
    payload: Parameters<typeof importData>[0];
  } | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [includePrivate, setIncludePrivate] = useState(true);
  const [includeEvents, setIncludeEvents] = useState(true);

  const [exportError, setExportError] = useState<string | null>(null);

  const [persons, setPersons] = useState<Person[]>([]);
  const [exportRootId, setExportRootId] = useState<string | null>(null);

  useEffect(() => {
    async function fetchPersons() {
      try {
        const { createClient } = await import("@/utils/supabase/client");
        const supabase = createClient();

        let allFetched: Person[] = [];
        let from = 0;
        const step = 1000;

        while (true) {
          const { data } = await supabase
            .from("persons")
            .select("id, full_name, birth_year, gender, avatar_url, generation")
            .order("birth_year", { ascending: true, nullsFirst: false })
            .range(from, from + step - 1);

          if (!data || data.length === 0) break;
          allFetched = allFetched.concat(data as Person[]);
          if (data.length < step) break;
          from += step;
        }
        setPersons(allFetched);
      } catch (err) {
        console.error("Error fetching persons:", err);
      }
    }
    fetchPersons();
  }, []);

  const handleExport = async (format: "json" | "gedcom" | "csv") => {
    try {
      setIsExporting(true);
      const rootParam = exportRootId || undefined;
      const data = await exportData(
        rootParam,
        format !== "gedcom" && includePrivate,
        format !== "gedcom" && includeEvents,
      );

      if ("error" in data) {
        setExportError(loiSaoLuu(data.error));
        setTimeout(() => setExportError(null), 5000);
        return;
      }

      if (format === "csv") {
        const { exportToCsvZip } = await import("@/utils/csv");
        // @ts-expect-error: BackupPayload relationships type mismatch with Partial<Relationship>
        const zipBlob = await exportToCsvZip(data);
        const url = URL.createObjectURL(zipBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `giapha-export-${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" })}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        return;
      }

      let content = "";
      let type = "";
      let extension = "";

      if (format === "json") {
        content = JSON.stringify(data, null, 2);
        type = "application/json";
        extension = "json";
      } else {
        const { exportToGedcom } = await import("@/utils/gedcom");
        content = exportToGedcom(data);
        type = "text/plain";
        extension = "ged";
      }

      const blob = new Blob([content], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `giapha-export-${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" })}.${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Chưa tải được bản sao lưu.");
      setTimeout(() => setExportError(null), 5000);
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file && !isImporting) {
      const fileName = file.name.toLowerCase();
      if (fileName.endsWith(".csv")) {
        setImportStatus({
          type: "error",
          message: "Hãy chọn tệp .zip đã tải khi xuất CSV.",
        });
        return;
      }

      if (
        !fileName.endsWith(".json") &&
        !fileName.endsWith(".ged") &&
        !fileName.endsWith(".zip")
      ) {
        setImportStatus({
          type: "error",
          message: "Hãy chọn tệp .json, .ged, hoặc .zip hợp lệ.",
        });
        return;
      }
      setIsImporting(true);
      setImportStatus(null);
      try {
        let payload: Parameters<typeof importData>[0];
        if (fileName.endsWith(".ged")) {
          const { parseGedcom } = await import("@/utils/gedcom");
          payload = parseGedcom(await file.text()) as typeof payload;
        } else if (fileName.endsWith(".zip")) {
          const { parseCsvZip } = await import("@/utils/csv");
          payload = (await parseCsvZip(file)) as typeof payload;
        } else {
          payload = JSON.parse(await file.text());
        }
        if (
          !Array.isArray(payload?.persons) ||
          !payload.persons.length ||
          !Array.isArray(payload.relationships)
        ) {
          throw new Error("Tệp trống hoặc thiếu danh sách người hay quan hệ.");
        }

        const backup = await exportData(undefined, true, true);
        if ("error" in backup) {
          setImportStatus({ type: "error", message: loiSaoLuu(backup.error) });
          return;
        }
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob([JSON.stringify(backup)], {
            type: "application/json",
          }),
        );
        link.download = `giapha-truoc-phuc-hoi-${Date.now()}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        setConfirmation("");
        setPending({
          name: file.name,
          current: backup.persons.length,
          payload,
        });
      } catch (error) {
        setImportStatus({
          type: "error",
          message:
            error instanceof SyntaxError
              ? "Tệp JSON không hợp lệ."
              : error instanceof Error && error.message.startsWith("Tệp trống")
                ? error.message
                : error instanceof Error && error.message.startsWith("File ZIP")
                  ? "Tệp ZIP thiếu persons.csv hoặc relationships.csv."
                  : "Chưa đọc được tệp hoặc chưa tải được bản sao lưu.",
        });
      } finally {
        setIsImporting(false);
      }
    }
  };

  const handleConfirmImport = async () => {
    if (!pending || confirmation !== "PHỤC HỒI" || isImporting) return;
    if (
      !(await hoi({
        ten: "Xóa dữ liệu cũ và phục hồi?",
        noi: "Tệp đã chọn sẽ thay toàn bộ dữ liệu hiện tại. Phần nào thiếu trong tệp sẽ bị xóa.",
        nut: "Phục hồi",
      }))
    )
      return;
    try {
      setIsImporting(true);
      const { persons, relationships, person_details_private, custom_events } =
        pending.payload;
      const result = await importData({
        persons,
        relationships,
        person_details_private,
        custom_events,
      });
      if ("error" in result) {
        setImportStatus({
          type: "error",
          message: loiSaoLuu(result.error ?? "Chưa thể phục hồi dữ liệu."),
        });
        return;
      }

      const parts = [
        `${result.imported?.persons} thành viên`,
        `${result.imported?.relationships} quan hệ`,
      ];
      if (result.imported?.person_details_private) {
        parts.push(
          `${result.imported.person_details_private} thông tin riêng tư`,
        );
      }
      if (result.imported?.custom_events) {
        parts.push(`${result.imported.custom_events} sự kiện`);
      }

      setImportStatus({
        type: "success",
        message: `Phục hồi thành công! Đã nhập ${parts.join(", ")}.`,
      });
    } catch {
      setImportStatus({
        type: "error",
        message:
          "Chưa xác nhận được kết quả phục hồi. Hãy kiểm tra dữ liệu trước khi thử lại.",
      });
    } finally {
      setPending(null);
      setIsImporting(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="the-lua min-w-0">
        <h2 className="tieu-muc">Sao lưu</h2>
        <PersonSelector
          persons={persons}
          selectedId={exportRootId}
          onSelect={(id) => {
            setExportRootId(id);
            setIncludePrivate(!id);
            setIncludeEvents(!id);
          }}
          label="Sao lưu từ"
          showAllOption
          allOptionLabel="Toàn bộ gia phả"
          className="w-full"
        />
        <fieldset className="my-5">
          <legend className="nhan">Kèm theo khi xuất JSON và CSV</legend>
          <label htmlFor="private" className="flex gap-3 items-center min-h-12">
            <input
              id="private"
              type="checkbox"
              className="o-tich"
              checked={includePrivate}
              onChange={(e) => setIncludePrivate(e.target.checked)}
            />
            Thông tin riêng
          </label>
          <label htmlFor="events" className="flex gap-3 items-center min-h-12">
            <input
              id="events"
              type="checkbox"
              className="o-tich"
              checked={includeEvents}
              onChange={(e) => setIncludeEvents(e.target.checked)}
            />
            Việc họ của cả gia phả
          </label>
        </fieldset>
        <div className="flex flex-wrap gap-3">
          {(["json", "gedcom", "csv"] as const).map((format) => (
            <button
              key={format}
              className={format === "json" ? "nut chinh" : "nut"}
              disabled={isExporting}
              onClick={() => handleExport(format)}
            >
              Xuất {format === "csv" ? "CSV (.zip)" : format.toUpperCase()}
            </button>
          ))}
        </div>
        {isExporting && <p role="status">Đang sao lưu…</p>}
        {exportError && (
          <p className="loi mt-3" role="alert">
            {exportError}
          </p>
        )}
      </section>
      <section className="the-lua min-w-0 space-y-5">
        <h2 className="tieu-muc">Phục hồi</h2>
        <p className="loi">
          Phục hồi sẽ xóa toàn bộ dữ liệu hiện tại và thay bằng dữ liệu trong
          tệp.
        </p>
        <p>Chọn bản sao lưu .json, .ged hoặc .zip.</p>
        <input
          type="file"
          aria-label="Tệp phục hồi"
          accept=".json,.ged,.zip,.csv"
          hidden
          ref={fileInputRef}
          onChange={handleFileChange}
        />
        <button
          className="nut"
          disabled={isImporting}
          onClick={() => fileInputRef.current?.click()}
        >
          {isImporting ? "Đang xử lý…" : "Chọn tệp phục hồi"}
        </button>
        {importStatus && (
          <p
            role="status"
            className={importStatus.type === "error" ? "loi" : ""}
          >
            {importStatus.message}
          </p>
        )}
      </section>
      {pending && (
        <HopThoai
          ten="Kiểm tra bản sao lưu"
          dong={() => setPending(null)}
          ban={isImporting}
        >
          <div className="space-y-4 wrap-anywhere">
            <p>
              Hiện có <b>{pending.current} người</b>. Tệp <b>{pending.name}</b>{" "}
              có <b>{pending.payload.persons.length} người</b>.
            </p>
            <p className="loi">
              Tệp mới sẽ thay toàn bộ hồ sơ, quan hệ, thông tin riêng và việc
              họ. Phần nào thiếu trong tệp sẽ bị xóa.
            </p>
            <p>
              Hãy kiểm tra bản sao lưu vừa tải về và cất ở nơi kín đáo trước khi
              tiếp tục.
            </p>
            <div>
              <label className="nhan" htmlFor="restore">
                Gõ <b>PHỤC HỒI</b> để xác nhận
              </label>
              <input
                className="o-nhap"
                id="restore"
                autoComplete="off"
                value={confirmation}
                disabled={isImporting}
                onChange={(e) => setConfirmation(e.target.value)}
              />
            </div>
          </div>
          <div className="hang-nut">
            <button
              className="nut"
              disabled={isImporting}
              onClick={() => setPending(null)}
            >
              Hủy
            </button>
            <button
              className="nut chinh"
              onClick={handleConfirmImport}
              disabled={isImporting || confirmation !== "PHỤC HỒI"}
            >
              {isImporting ? "Đang phục hồi…" : "Tiếp tục"}
            </button>
          </div>
          {hop}
        </HopThoai>
      )}
    </div>
  );
}
