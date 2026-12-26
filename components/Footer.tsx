export interface FooterProps {
  className?: string;
  showDisclaimer?: boolean;
}

/** Mã gốc: Gia Phả OS của HomieLab, giấy phép MIT (xem tệp LICENSE). */
export default function Footer({
  className = "",
  showDisclaimer = false,
}: FooterProps) {
  if (!showDisclaimer) return null;
  return (
    <footer
      className={`py-8 text-center text-base text-secondary ${className} bg-(--lua-nen)`}
    >
      <div className="max-w-7xl mx-auto px-4">
        <p>Nếu thấy thông tin còn thiếu hoặc sai, xin báo người quản lý.</p>
      </div>
    </footer>
  );
}
