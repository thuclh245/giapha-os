---
version: alpha
name: GiaPha-OS
description: A modern, elegant, and secure open-source family tree platform designed for Vietnamese families to preserve their lineage and heritage.
colors:
  primary: "#1c1917"
  secondary: "#57534e"
  tertiary: "#d97706"
  neutral: "#fafaf9"
  surface: "#ffffff"
  border: "#e7e5e4"
  error: "#dc2626"
typography:
  headline-display:
    fontFamily: Playfair Display
    fontSize: 64px
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Playfair Display
    fontSize: 30px
    fontWeight: 700
    lineHeight: 1.2
  headline-md:
    fontFamily: Playfair Display
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.3
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.6
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.4
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1
rounded:
  sm: 4px
  md: 8px
  lg: 12px
  xl: 16px
  "3xl": 24px
  full: 9999px
spacing:
  base: 16px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  "2xl": 48px
  "3xl": 64px
  gutter: 24px
  margin: 32px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: 16px
  button-primary-hover:
    backgroundColor: "#292524"
  button-amber:
    backgroundColor: "{colors.tertiary}"
    textColor: "{colors.primary}"
    rounded: "{rounded.full}"
    padding: 10px
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.secondary}"
    rounded: "{rounded.xl}"
    padding: 16px
  button-outline-hover:
    backgroundColor: "{colors.neutral}"
  divider:
    backgroundColor: "{colors.border}"
    height: 1px
  badge-error:
    backgroundColor: "{colors.error}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: 4px 8px
  card-feature:
    backgroundColor: "rgba(255, 255, 255, 0.7)"
    rounded: "{rounded.3xl}"
    padding: 32px
---

# GiaPha-OS Design System

## Overview

**GiaPha-OS** is a modern, elegant, and secure open-source family tree platform designed for Vietnamese families to preserve, trace, and pass down their lineage, history, and cultural traditions. The design balances professional modern aesthetics with visual indicators of respect and tradition.

The interface evokes an organic, trustworthy feel through warm limestone backgrounds and crisp typography. Visual details balance technical precision (for timestamps, relations, and lineages) with high-fidelity editorial layouts (for family homepages and history scrolls).

---

## Colors

The palette is rooted in soft, warm neutrals, high-contrast primary dark slate, and an evocative golden-amber accent representing lineage, tradition, and harvest.

- **Primary (#1C1917):** A deep charcoal (Stone-900) used for headlines, core branding, and important interactive actions to guarantee maximum readability and weight.
- **Secondary (#57534E):** A sophisticated granite grey (Stone-600) used for metadata, inactive states, icons, and supporting structural layouts.
- **Tertiary (#D97706):** A golden warm amber (Amber-600) representing heritage, warmth, and lineage. Used exclusively as an accent for focus outlines, primary badges, and key interactive highlights.
- **Neutral (#FAFAF9):** A soft warm limestone (Stone-50) serving as the main canvas backdrop, providing a softer and more organic feel than sterile hospital white.
- **Surface (#FFFFFF):** Pure white used for elevated content layers such as member cards, detail dialogs, and navigation headers.
- **Border (#E7E5E4):** Stone-200 used for subtle grid lines and component borders.

---

## Typography

The type system pairs the elegance of **Playfair Display** (for traditional editorial headings and branding) with the readability of **Inter** (for UI elements, dense data displays, and complex family tree structures).

- **Branding & Headings:** Set in *Playfair Display* with robust weights to create a sense of heritage, lineage, and permanence.
- **Body & Controls:** Set in *Inter* to ensure crisp legibility at small sizes, particularly within name nodes on the family chart.
- **Data & Relationships:** Capitalized *Inter* is used for relational tags (e.g., "CHỒNG", "VỢ") with slight letter-spacing for premium technical clarity.

---

## Layout

The page architecture follows a fluid model with special focus on horizontal scrolling capabilities for large phả hệ structures.

- **Fluid Grid:** Mobile-first container padding scaling up dynamically for large desktop display setups (max width 1280px).
- **Tree Spacing:** The phả hệ visualization uses standardized layout spacing to organize nodes and relationship lines without overlapping.
- **Containment:** Components are grouped logically inside elevated background cards with generous inner padding (`spacing.lg` to `spacing.xl`) and high backdrop-blur values (`backdrop-blur-xl`).

---

## Elevation & Depth

Visual layers are structured logically using physical and color tonal hierarchies.

- **Tonal Layers:** Rather than deep dark box shadows, depth is achieved by stacking absolute white (`#FFFFFF`) surfaces on top of the limestone neutral background (`#FAFAF9`), often styled with `bg-white/70 backdrop-blur-xl`.
- **Soft Shadows:** Interactive cards utilize micro-shadows (`shadow-[0_8px_30px_rgb(0,0,0,0.04)]`) that scale dynamically to a higher elevation (`shadow-[0_20px_40px_rgb(0,0,0,0.08)]`) with smooth translate transforms (`-translate-y-1`) on hover.
- **Rings:** Key focused states use `ring-2 ring-white` or `ring-stone-100` to establish clean separation between parent containers.

---

## Shapes

Soft, consistent curves bring warmth and modern approachability to the digital archive.

- **Architectural Curves:** Interactive buttons, input fields, and member card containers use curved aesthetics (`rounded-2xl` and `rounded-3xl`) to establish an elegant, organic feel.
- **Rounded Avatars:** Circular elements (`rounded-full`) are reserved for profile pictures, gender indicators, and secondary navigation buttons.

---

## Components

Style patterns for primary component atoms:

- **Buttons:**
  - *Primary Button:* Styled in đỏ son (`--son`, `#A32A22`) with rounded-2xl curves, ngà text (`--lua-the`), and hover translation effects.
  - *Action Badge Button:* Styled in amber (`#D97706`) with rounded-full curves for focal actions (e.g., adding members, sharing tree).
  - *Outline Button:* Transparent background, thin borders (`border-stone-200`), stone-600 text, and a transition to limestone background on hover.
- **FamilyNodeCard:**
  - Standard card structure with size scaling (`w-20` on mobile up to `w-28` on desktop).
  - Semi-transparent white background with active blur and a smooth 1px white border.
  - Profile pictures with rounded-full outlines, utilizing distinct color backgrounds based on genders (male/female visual cues).
- **Dialogs & Modals:**
  - Framed in full screen masks on mobile, scaling to centered `rounded-3xl` drawers on desktop.
  - Clean divider lines and ample internal padding.

---

## Do's and Don'ts

- **Do** pair Playfair Display for branding/headlines with Inter for data to maintain clear heritage styling.
- **Don't** use sterile pure black backgrounds or pure gray shadows; always keep shadow values extremely soft and transparent.
- **Do** verify contrast ratios between the golden amber actions and their backgrounds.
- **Don't** mix square/sharp corners with organic card shapes. All main content cards should utilize uniform `rounded-3xl` styles.

## Cây gia phả
- Nền #f8f1e8, từ đường có biển HỌ và câu đối. Vợ chồng chung khung Mây cuộn SVG, mỗi người một dải, tên Playfair Display 700.
- Còn sống hoặc chưa rõ dùng vàng kim #ecca80–#fcefc6–#f0d596–#fdf3d3–#e9c678, chữ #5f3208 cho nam. Nữ dùng vàng hồng #eebfae–#fce6dc–#f2cdbf–#fdeee7–#ecb9a8, chữ #87213f. Giới tính khác dùng ngà #fffaf0.
- Đã mất theo hồ sơ dùng đỏ #8c2019 viền vàng, chữ #ffe28c (nữ #ffd6e2), sen bên trái đúng dòng. Không suy đoán tình trạng.
- Ông tổ và Bà tổ luôn đỏ có sen. Cụ đầu chi luôn đỏ, có sen khi đã mất hoặc chi đã từ năm đời trở lên. Ảnh tròn thay cuộn trái khi bật ảnh và không có sen.
- Chỉ hiện tên, không chú giải, không ghi quan hệ nuôi. Vai, đời, tình trạng đã biết và năm nằm trong nhãn trợ năng.
- Thanh điều khiển nằm trên cây: một nút chỉ ghi "Lọc" (nền son khi đang lọc chi hoặc người), trong đó có Xem (cả họ, chi), Đến đời, Ai (con trai, con gái, con dâu, con rể nếu có). Mặc định Cả họ đến đời 3, điện thoại đời 2. Nhãn số con cháu mở hoặc thu nhánh.
- Chọn ai thì chỉ hiện người đó. Người bị ẩn nhưng còn con cháu đang hiện thì giữ lại, vẽ nhạt, để cây không đứt. Ông tổ, Bà tổ, cụ đầu chi không bao giờ ẩn hay nhạt.

- Nút "Hiện ảnh / Thu gọn" đổi ô mây thành thẻ ảnh như trang Danh sách. Bật tắt không làm cây nhảy: đang toàn cảnh thì vẫn toàn cảnh, đang phóng to thì giữ người ở giữa. Mọi thẻ rộng 168, cao 204, tên một hay hai dòng đều bằng nhau.

## Cuốn thư hồ sơ
- Dùng mẫu đã duyệt 21-cuon-thu-v2 với lụa gấm vàng, trục, tua và chữ Playfair Display trên lụa. Bản sen trắng, trục đỏ sẫm theo sen trên cây.
- Hai cột trên máy tính, mở dọc khi rộng tối đa 680px. Chỉ chuyển động bằng transform và opacity, tắt khi người dùng giảm chuyển động.

## Trang và hộp thoại
- Mọi trang dùng ba màu lụa: nền `--lua-nen`, thẻ `--lua-the`, viền `--lua-vien`. Tiêu đề, đầu bảng và báo lỗi dùng `--son`. Không để nền trắng hay xám trống, không dùng màu Tailwind mặc định (stone, amber, indigo, blue, rose, emerald).
- Trang biểu mẫu, quản trị, thông báo dùng `components/chung/TrangViec` (dải tranh, tên trang, nút). Hộp thoại dùng `components/chung/HopThoai`, hỏi lại trước khi xóa dùng `useXacNhan`, không dùng `alert` hay `confirm` của trình duyệt.
- Ô nhập `.o-nhap`, nhãn `.nhan`, thẻ `.the-lua`, tiêu đề mục `.tieu-muc`, bảng `.bang-lua`, nút `.nut` và một `.nut.chinh` (nền `--son`, viền `--lua-vien`, không dùng nút đen) cho việc chính của trang. Vùng bấm tối thiểu 3rem.
- Chỗ hiện mặt người dùng `components/chung/ChanDung`: ảnh thật, chưa có thì hình tượng trưng trúc (nam) hoặc sen (nữ) cho mọi đời. Không vẽ mặt thay các cụ. Không dùng chữ cái đầu của tên.
- Tên họ viết thư pháp (chốt 26/12/2026, kiểu "Bút lông chân phương"): trang chủ dùng chữ viết tay `trang-chu/ho-le-huy.webp`, có nét hoa sen vàng bên dưới; tên gia phả ở góc trên dùng phông Charm (`--thu-phap`). Chỉ dùng cho tên họ, tiêu đề và tên người vẫn Playfair Display.
- Thanh trên cùng và thanh dưới của điện thoại: nền lụa ngà, viền dải gấm vàng cắt từ cuốn thư (`public/giao-dien/khung/`), tên họ và mục đang mở dùng `--son`. Không để thanh trắng.
- Bảng màu và bố cục đã chốt ngày 26/12/2026, chi tiết ở `.claude/skills/mau-sac-bo-cuc/SKILL.md`.
