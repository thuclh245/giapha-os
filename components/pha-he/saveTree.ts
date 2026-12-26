// html-to-image không tự nhúng border-image và ảnh trên ::after.
async function inline(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw Error();
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve('url("' + reader.result + '")');
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function prepareCopy(copy: HTMLElement) {
  const cache = new Map<string, Promise<string>>();
  await Promise.all([
    ...Array.from(copy.querySelectorAll("img"), async (img) => {
      img.loading = "eager";
      try {
        await img.decode();
      } catch {
        const frame = img.closest<HTMLElement>("[data-khung]");
        if (!frame) {
          if (img.closest("[data-person]")) {
            img.remove();
            return;
          }
          throw Error();
        }
        img.src =
          "/giao-dien/danh-sach/trong-" +
          (frame.closest("button")?.dataset.gender ?? "nam") +
          ".webp";
        await img.decode();
      }
    }),
    ...Array.from(
      copy.querySelectorAll<HTMLElement>("[data-card],[data-khung]"),
      async (el) => {
        const card = el.hasAttribute("data-card");
        const css = card
          ? getComputedStyle(el).borderImageSource
          : getComputedStyle(el, "::after").backgroundImage;
        const url = css.match(/^url\(["']?([^"')]+)/)?.[1];
        if (!url) return;
        if (!cache.has(url)) cache.set(url, inline(url));
        const image = await cache.get(url)!;
        if (card) el.style.borderImageSource = image;
        else {
          const rim = document.createElement("span");
          rim.style.cssText =
            "position:absolute;inset:0;background:center/contain no-repeat " +
            image;
          el.append(rim);
        }
      },
    ),
  ]);
}
