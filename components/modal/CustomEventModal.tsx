"use client";
import NgayDuong from "../lich/NgayDuong";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { CustomEventRecord } from "@/utils/eventHelpers";
import { useUser } from "../UserProvider";
import { lunar as toLunar } from "../pha-he/dates";
import { ngayAm } from "@/utils/lich-viet/viec-ho";
import { valid, parseDay, solarFor } from "../lich/ngay";
import HopThoai, { useXacNhan } from "../chung/HopThoai";

interface Props {
  eventToEdit: CustomEventRecord | null;
  initialName?: string;
  selected: string;
  onClose: () => void;
  onSuccess: (date?: string) => void;
}
export default function CustomEventModal({
  eventToEdit: event,
  initialName,
  selected,
  onClose,
  onSuccess,
}: Props) {
  const { user, profile, isAdmin, supabase } = useUser();
  const canEdit =
    !!profile?.is_active &&
    !!user &&
    (!event || isAdmin || user.id === event.created_by);
  const [hoi, hop] = useXacNhan();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [solar, setSolar] = useState(event?.event_date ?? selected);
  const [lunar, setLunar] = useState(false);
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [leap, setLeap] = useState(false);
  const date = lunar ? solarFor(+day, +month, +year, leap) : solar;
  const saving = useRef(false);
  const newId = useRef("");
  const form = useRef<HTMLFormElement>(null);

  async function dismiss() {
    if (busy || hop) return;
    const fields = new FormData(form.current!);
    const changed =
      canEdit &&
      (date !== (event?.event_date ?? selected) ||
        fields.get("name") !== (event?.name ?? initialName ?? "") ||
        fields.get("location") !== (event?.location ?? "") ||
        fields.get("content") !== (event?.content ?? ""));
    if (
      !changed ||
      (await hoi({ ten: "Bỏ thay đổi chưa lưu?", nut: "Bỏ thay đổi" }))
    )
      onClose();
  }

  const back = useEffectEvent(() => {
    // Giữ mốc khi người dùng muốn tiếp tục nhập hoặc đang lưu.
    history.pushState({ ghiViec: true }, "", location.href);
    if (hop) {
      form.current?.parentElement
        ?.querySelector("dialog")
        ?.dispatchEvent(new Event("cancel", { cancelable: true }));
    } else void dismiss();
  });
  useEffect(() => {
    if (!history.state?.ghiViec)
      history.pushState({ ghiViec: true }, "", location.href);
    const handleBack = () => back();
    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, []);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canEdit || saving.current || hop) return;
    const remove =
      (e.nativeEvent as SubmitEvent).submitter?.getAttribute("name") ===
      "remove";
    const fields = new FormData(e.currentTarget);
    if (
      remove &&
      (!event ||
        !(await hoi({
          ten: `Xóa “${event.name}” khỏi lịch họ?`,
          noi: "Không thể hoàn tác.",
          nut: "Xóa",
        })))
    )
      return;
    const name = String(fields.get("name") ?? "").trim();
    if (!remove && (!valid(date) || !name))
      return setError("Hãy nhập tên việc và ngày hợp lệ.");
    const payload = {
      name,
      event_date: date,
      location: fields.get("location") || null,
      content: fields.get("content") || null,
    };
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const table = supabase.from("custom_events");
      const query = event
        ? (remove ? table.delete() : table.update(payload)).eq("id", event.id)
        : table.upsert({ id: (newId.current ||= crypto.randomUUID()), ...payload });
      const { error } = await query.select("id").single();
      if (error) throw error;
      onSuccess(remove ? undefined : date);
      onClose();
    } catch {
      setError(
        remove
          ? "Chưa xóa được việc này. Hãy thử lại."
          : "Chưa lưu được việc này. Hãy thử lại.",
      );
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <HopThoai
      ten={!event ? "Ghi việc" : canEdit ? "Sửa việc họ" : "Việc họ"}
      dong={dismiss}
      ban={busy}
    >
      {hop}
      <form ref={form} onSubmit={save} aria-busy={busy}>
        <fieldset
          disabled={busy}
          className="grid min-w-0 gap-3 text-left wrap-anywhere [&_.o-nhap]:bg-(--lua-the)"
        >
          <label htmlFor="event-name" className="nhan min-w-0">
            Tên việc
            <input
              id="event-name"
              className="o-nhap mt-1 font-normal"
              name="name"
              required
              defaultValue={event?.name ?? initialName}
              readOnly={!canEdit}
            />
          </label>
          {canEdit && (
            <label
              htmlFor="event-lunar"
              className="flex gap-3 items-center min-h-12 cursor-pointer"
            >
              <input
                id="event-lunar"
                className="o-tich"
                type="checkbox"
                checked={lunar}
                onChange={(e) => {
                  if (
                    e.target.checked &&
                    valid(solar) &&
                    !day &&
                    !month &&
                    !year
                  ) {
                    const d = parseDay(solar);
                    const am = toLunar(
                      d.getFullYear(),
                      d.getMonth() + 1,
                      d.getDate(),
                    );
                    if (am) {
                      setDay(String(am.day));
                      setMonth(String(am.month));
                      setYear(String(am.number));
                      setLeap(am.leap);
                    }
                  } else if (!e.target.checked && valid(date)) setSolar(date);
                  setLunar(e.target.checked);
                }}
              />
              Nhập ngày âm lịch
            </label>
          )}
          {lunar ? (
            <>
              <div className="grid grid-cols-3 gap-2 [&_input]:px-2">
                <label htmlFor="event-day" className="nhan min-w-0">
                  Ngày
                  <input
                    id="event-day"
                    className="o-nhap mt-1 font-normal"
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                  />
                </label>
                <label htmlFor="event-month" className="nhan min-w-0">
                  Tháng
                  <input
                    id="event-month"
                    className="o-nhap mt-1 font-normal"
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                  />
                </label>
                <label htmlFor="event-year" className="nhan min-w-0">
                  Năm
                  <input
                    id="event-year"
                    className="o-nhap mt-1 font-normal"
                    type="number"
                    min={1000}
                    max={9999}
                    required
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                  />
                </label>
              </div>
              <label
                htmlFor="event-leap"
                className="flex gap-3 items-center min-h-12 cursor-pointer"
              >
                <input
                  id="event-leap"
                  className="o-tich"
                  type="checkbox"
                  checked={leap}
                  onChange={(e) => setLeap(e.target.checked)}
                />
                Tháng nhuận
              </label>
              <output>
                {valid(date)
                  ? "Dương lịch " + date.split("-").reverse().join("/")
                  : day && month && year
                    ? "Ngày âm lịch không hợp lệ."
                    : ""}
              </output>
            </>
          ) : (
            <>
              <fieldset className="min-w-0">
                <legend className="nhan">Ngày dương lịch</legend>
                <NgayDuong
                  field
                  value={solar}
                  readOnly={!canEdit}
                  onChange={(value) => {
                    setSolar(value);
                    setDay("");
                    setMonth("");
                    setYear("");
                    setLeap(false);
                  }}
                />
              </fieldset>
              <output>{valid(date) && ngayAm(parseDay(date))}</output>
            </>
          )}
          <label htmlFor="event-location" className="nhan min-w-0">
            Nơi gặp
            <input
              id="event-location"
              className="o-nhap mt-1 font-normal"
              name="location"
              defaultValue={event?.location ?? ""}
              readOnly={!canEdit}
            />
          </label>
          <label htmlFor="event-content" className="nhan min-w-0">
            Ghi chú
            <textarea
              id="event-content"
              className="o-nhap mt-1 font-normal"
              name="content"
              defaultValue={event?.content ?? ""}
              readOnly={!canEdit}
            />
          </label>
          {error && (
            <p className="loi" role="alert">
              {error}
            </p>
          )}
          <div className="hang-nut">
            <button
              type="button"
              className="nut"
              disabled={busy}
              onClick={dismiss}
            >
              {canEdit ? "Hủy" : "Đóng"}
            </button>
            {canEdit && (
              <button className="nut chinh" disabled={busy || !valid(date)}>
                Lưu
              </button>
            )}
            {event && canEdit && (
              <button
                className="nut"
                name="remove"
                formNoValidate
                disabled={busy}
              >
                Xóa
              </button>
            )}
          </div>
        </fieldset>
      </form>
    </HopThoai>
  );
}
