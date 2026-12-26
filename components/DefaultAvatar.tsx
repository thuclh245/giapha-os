import { tenGoi } from "@/utils/lich-viet/viec-ho";

export const AVATAR_VERSION = "v2"; // còn dùng ở BubbleMapTree

/** Khi thiếu ảnh: chữ cái đầu của tên trên nền giấy, cùng vẻ với ChanDung. */
export default function DefaultAvatar({
  name,
  size = 64,
}: {
  name: string;
  size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      className="flex h-full w-full items-center justify-center font-semibold text-secondary"
      style={{
        fontSize: size * 0.42,
        background: "color-mix(in srgb, var(--tertiary) 9%, var(--neutral))",
      }}
    >
      {tenGoi({ full_name: name }).charAt(0).toLocaleUpperCase("vi")}
    </span>
  );
}
