import Image from "next/image";

/** Màn hình chờ: bông sen nổi trên mặt nước, vòng sóng lan nhẹ. Chỉ hiện khi phải đợi hơn 0,2 giây. */
export default function LoadingComponent() {
  return (
    <main className="cho-mo">
      <div role="status">
        <div className="sen" aria-hidden="true">
          <i />
          <i />
          <i />
          <Image
            src="/giao-dien/pha-he/sen.webp"
            width={384}
            height={336}
            alt=""
            loading="eager"
            unoptimized
          />
        </div>
        Đang mở gia phả…
      </div>
    </main>
  );
}
