# Đưa gia phả lên Vercel

## Trước khi mở

- [ ] Ghi lại tên miền, mã commit và liên kết bản Production đang tốt. Kiểm tra quyền quay lui. Sao lưu riêng cơ sở dữ liệu, Auth và tệp Storage. Thử khôi phục ở môi trường tách biệt.
- [ ] Dùng kho mã và nhánh của gia đình. Chọn Next.js, Node.js 22, Install Command `npm ci`, Build Command `npm run build`. Xem nhật ký để xác nhận npm dùng `package-lock.json`. Kho còn `bun.lock` thiếu `three` và `@types/three`, tránh dựa vào tự nhận diện.
- [ ] Đặt riêng cho Production và Preview ba biến `SITE_NAME` (Gia phả họ Lê Huy), `NEXT_PUBLIC_SUPABASE_URL` (HTTPS), `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` (publishable hoặc anon). Preview dùng dự án Supabase thử, bật bảo vệ truy cập. Không đưa service_role, mật khẩu, XEM_THU, EXAMPLE_EMAIL, EXAMPLE_PASSWORD hay DEMO_DOMAIN vào Vercel. Triển khai lại sau khi đổi biến. Kiểm tra đúng dự án vì bước dựng chỉ kiểm tra định dạng.
- [ ] Chỉ triển khai mã đã rà trong Git. Loại dữ liệu, bản sao lưu, ảnh thử khỏi public và các trang demo khỏi app. Không dùng máy chủ xem thử làm lệnh chạy. Kiểm tra danh sách tài khoản Auth không có tài khoản mẫu.
- [ ] Bản web cũ cho mọi người đăng ký vào thẳng, bản nâng cấp giữ nguyên quyền ấy. Mở trang Tài khoản, khóa mọi tài khoản không nhận ra trước khi báo cho cả họ.
- [ ] Dự án mới dùng `docs/schema.sql` trong Supabase. Giữ kín truy cập đến khi chủ nhà đã có tài khoản quản trị hoạt động vì người đăng ký đầu tiên được quyền này. Với dự án hiện có, đối chiếu lịch sử và thử các migration còn thiếu theo thứ tự trên bản sao, nhất là hai tệp 20261223 và tệp 20261226. Kiểm tra RLS, RPC và quyền Storage trước khi chuyển. Không chạy seed hay SQL trong danger.
- [ ] Trong Supabase, mục Storage, đặt cho hai kho avatars và gallery: tối đa 10 MB, chỉ nhận image/jpeg, image/png, image/webp, image/gif, image/avif, image/heic, image/heif. Mục Authentication đặt mật khẩu tối thiểu 8 ký tự.
- [ ] Tên miền holehuy.vn dùng DNS của Cloudflare. Gắn tên miền trong Vercel (Settings, Domains), nhập đúng bản ghi Vercel đưa vào Cloudflare và để chế độ DNS only (mây xám). Bật proxy (mây cam) dễ làm Vercel không gia hạn được chứng chỉ, sinh lỗi 525.
- [ ] Cấu hình Site URL và các địa chỉ chuyển hướng Auth đúng tên miền. Kiểm tra đăng nhập, chờ duyệt và đăng xuất trên Preview.
- [ ] Chốt phạm vi công khai. Khách đọc được tên và quan hệ qua `gia_pha_cong_khai`. Máy tìm kiếm được phép đọc chỉ thị noindex. Chỉ thị này không kiểm soát truy cập. Theo schema, avatars và gallery công khai qua URL. Nếu ảnh chỉ dành cho thành viên, dừng mở thật đến khi cả Storage và mã đọc ảnh có kiểm soát quyền.
- [ ] Chạy CI và xem cảnh báo phụ thuộc trên hệ thống có mạng. CI tạo cây giả 616 người và dùng ảnh lụa thay ảnh thử. Kiểm thêm trên máy riêng với đúng bộ ảnh thử và dữ liệu được phép dùng. Không tải dữ liệu thật lên CI.
- [ ] Kiểm tra Preview dựng được phông Google, đúng dấu tiếng Việt, ảnh Supabase, tên họ, favicon, ảnh chia sẻ và biểu tượng cài trên điện thoại. Thử cả màn hình dọc và trình chiếu toàn màn hình.

## Ngay sau khi chuyển tên miền

- [ ] Mở cửa sổ riêng tư. Thử cổng vào, cây, đăng nhập, đường dẫn sai và `/setup` (404, không có SQL). Kiểm tra robots.txt, manifest, URL tuyệt đối của ảnh chia sẻ và X-Robots-Tag noindex.
- [ ] Kiểm tra nosniff, same-origin, DENY và Permissions-Policy trên phản hồi HTTPS. Trang đăng nhập và dashboard không được lưu ở bộ nhớ đệm dùng chung. Thử hai phiên khác quyền, tải lại sau đăng xuất và kiểm tra cả phản hồi dữ liệu trang.
- [ ] So quyền khách, người chờ duyệt, thành viên và quản trị viên. Chỉ chính chủ và quản trị xem nghề nghiệp, nơi ở, điện thoại. Quan hệ nuôi được che trên giao diện của thành viên, nhưng thành viên biết gọi thẳng API Supabase vẫn đọc được. Kiểm tra URL ảnh khi đăng xuất.
- [ ] Theo dõi lỗi máy chủ, chuyển hướng lặp, RPC và ảnh lỗi. Không ghi dữ liệu hồ sơ hay mã phiên vào báo cáo. Dừng phát hành khi sai quyền.

## Quay lui

1. Tạm dừng thay đổi dữ liệu và phát hành tiếp. Ghi lại thời điểm, bản lỗi và thay đổi Supabase. Nếu lộ dữ liệu, chặn nguồn truy cập ngay, kể cả Storage.
2. Kiểm tra bản cũ dùng được với schema, quyền và cấu hình hiện tại. Nếu không tương thích, giữ hạn chế truy cập và thống nhất phương án với người quản lý dữ liệu trước khi chuyển.
3. Trong dự án Vercel, mở Deployments, chọn bản Production tốt đã ghi, dùng Instant Rollback hoặc Rollback và xác nhận đúng đích. Nếu không có tùy chọn này, kiểm tra quyền và khả năng đưa bản tốt lên Production bằng Promote to Production.
4. Kiểm tra lại tên miền, phiên, quyền và nhật ký như trên. Quay lui Vercel chỉ đổi bản phục vụ web. Bản cũ dùng cấu hình lúc dựng. Supabase, ảnh, tài khoản và các thay đổi dữ liệu vẫn còn. Không tự phục hồi đè dữ liệu mới.
5. Sau khi sửa, thử lại trên Preview, đưa bản đã xác nhận lên Production và kiểm tra trạng thái tự triển khai của nhánh chính.
