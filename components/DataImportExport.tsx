"use client";

import { exportData, importData } from "@/app/actions/data";
import { Person, Relationship } from "@/types";
import { computeGenerations } from "@/utils/thu-bac";
import HopThoai, { useXacNhan } from "./chung/HopThoai";
import { useRef, useState } from "react";
import PersonSelector from "./PersonSelector";

function loiSaoLuu(message: string) {
  if (message.includes("admin")) return "Chỉ quản trị viên mới có quyền này.";
  if (message.startsWith("Lỗi tải dữ liệu"))
    return "Chưa tải được dữ liệu gia phả.";
  return message;
}

class LoiTep extends Error {}

function kiemTep(payload: Parameters<typeof importData>[0]) {
  const { persons, relationships, person_details_private: details = [] } = payload;
  if (!Array.isArray(details) || !Array.isArray(payload.custom_events ?? []) ||
      [...persons, ...relationships, ...details, ...(payload.custom_events ?? [])]
        .some((row) => !row || typeof row !== "object" || "__parsed_extra" in row))
    throw new LoiTep("Tệp có dòng sai cấu trúc.");
  if (details.some((d) =>
    d?.phone_number != null && typeof d.phone_number !== "string"
  )) throw new LoiTep("Số điện thoại có thể mất số 0 đầu. Hãy dùng bản JSON.");
  const ids = new Set(persons.map((p) => p.id));
  if (ids.size !== persons.length || persons.some((p) => !p.id || !p.full_name))
    throw new LoiTep("Hồ sơ thiếu tên, thiếu mã hoặc trùng mã.");
  const couples = new Set<string>();
  for (const r of relationships) {
    if (!ids.has(r.person_a) || !ids.has(r.person_b) || r.person_a === r.person_b ||
        !["marriage", "biological_child", "adopted_child"].includes(r.type))
      throw new LoiTep("Quan hệ trong tệp không hợp lệ.");
    if (r.type === "marriage") {
      const key = JSON.stringify([r.person_a, r.person_b]);
      if (couples.has(key)) throw new LoiTep("Tệp có quan hệ vợ chồng bị trùng.");
      couples.add(key);
    }
  }
  try {
    computeGenerations(persons, relationships as Relationship[]);
  } catch {
    throw new LoiTep("Không tính được đời. Hãy kiểm tra quan hệ trong tệp.");
  }
}

export default function DataImportExport({ persons }: { persons: Person[] }) {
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

  const [exportRootId, setExportRootId] = useState<string | null>(null);

  const handleExport = async (format: "json" | "gedcom" | "csv") => {
    try {
      setExportError(null);
      setIsExporting(true);
      const rootParam = exportRootId || undefined;
      const data = await exportData(
        rootParam,
        format !== "gedcom" && includePrivate,
        format !== "gedcom" && includeEvents,
      );

      if ("error" in data) {
        setExportError(loiSaoLuu(data.error));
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
          const text = (await file.text()).trim();
          if (!/^0 +HEAD\s/.test(text) || !/\n0 +TRLR$/.test(text))
            throw new LoiTep("Tệp GEDCOM thiếu phần đầu hoặc cuối.");
          const ids = [...text.matchAll(/^0 +@([^@\r\n]+)@ +INDI\b/gm)].map((m) => m[1]);
          const known = new Set(ids);
          if (known.size !== ids.length ||
              [...text.matchAll(/^1 +(?:HUSB|WIFE|CHIL) +@([^@\r\n]+)@/gm)]
                .some((m) => !known.has(m[1])))
            throw new LoiTep("Tệp GEDCOM có mã người trùng hoặc bị thiếu.");
          payload = parseGedcom(text) as typeof payload;
        } else if (fileName.endsWith(".zip")) {
          const { parseCsvZip } = await import("@/utils/csv");
          payload = (await parseCsvZip(file)) as typeof payload;
        } else {
          payload = JSON.parse((await file.text()).trim());
        }
        if (
          !Array.isArray(payload?.persons) ||
          !payload.persons.length ||
          !Array.isArray(payload.relationships)
        ) {
          throw new LoiTep("Tệp trống hoặc thiếu danh sách người hay quan hệ.");
        }

        kiemTep(payload);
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
              : error instanceof LoiTep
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
      }, pending.name.toLowerCase().endsWith(".ged"));
      if ("error" in result) {
        setImportStatus({
          type: "error",
          message: loiSaoLuu(result.error ?? "Chưa thể phục hồi dữ liệu."),
        });
        return;
      }

      setExportRootId(null);
      setIncludePrivate(true);
      setIncludeEvents(true);
      const parts = [
        `${result.imported?.persons} hồ sơ`,
        `${result.imported?.relationships} quan hệ`,
      ];
      if (result.imported?.person_details_private) {
        parts.push(
          `${result.imported.person_details_private} thông tin riêng tư`,
        );
      }
      if (result.imported?.custom_events) {
        parts.push(`${result.imported.custom_events} việc họ`);
      }

      setImportStatus({
        type: "success",
        message: `Đã phục hồi ${parts.join(", ")}.`,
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
        <fieldset disabled={isExporting || isImporting}>
          <PersonSelector
            persons={persons}
            selectedId={exportRootId}
            onSelect={(id) => {
              setExportRootId(id);
              setIncludePrivate(!id);
              setIncludeEvents(!id);
            }}
            label="Phạm vi sao lưu"
            showAllOption
            allOptionLabel="Toàn bộ gia phả"
            className="w-full"
          />
        </fieldset>
        <fieldset className="my-5" disabled={isExporting || isImporting}>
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
            Tất cả việc họ
          </label>
        </fieldset>
        <button
          className="nut chinh w-full"
          disabled={isExporting || isImporting}
          onClick={() => handleExport("json")}
        >
          Tải bản sao lưu (JSON)
        </button>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            className="nut"
            disabled={isExporting || isImporting}
            onClick={() => handleExport("gedcom")}
          >
            Xuất cho phần mềm gia phả (GEDCOM)
          </button>
          <button
            className="nut"
            disabled={isExporting || isImporting}
            onClick={() => handleExport("csv")}
          >
            Xuất bảng tính (CSV, tệp .zip)
          </button>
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
          disabled={isImporting || isExporting}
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
