# Nâng cấp tại chỗ, giữ dữ liệu

Dùng đúng dự án Supabase đang chạy. Không chạy `schema.sql`, `seed.sql`, thư mục `danger` hoặc nút **Phục hồi** trên dữ liệu thật để nâng cấp. Nếu đổi sang dự án khác, dừng tại đây vì các tệp này không sao chép tài khoản và ảnh sang dự án khác.

1. Nhờ người phụ trách chạy `docs/nang-cap/thu-nghiem.sh ../ban-cu` từ thư mục web mới. Cần Docker có sẵn postgres:16-alpine. Chỉ tiếp tục khi lệnh kết thúc thành công. Tệp `thu-quyen.sql` chỉ dùng trong máy thử.
2. Đăng nhập thử quản trị cũ. Chốt việc công khai cây và bảo vệ ảnh ở [bản đối chiếu](so-sanh.md). Ai có đường dẫn vẫn xem được ảnh nếu kho công khai. **Chưa bảo vệ được ảnh thì chưa mở web mới.**
3. Tạm ngừng đăng ký, đăng nhập và mọi thao tác ghi. Ghi lại phiên bản web cũ trên Vercel. Lưu bản sao toàn bộ DB gồm cấu trúc, quyền, Auth và thông tin Storage, sao lưu riêng tệp ảnh của cả hai kho. Kiểm tra khôi phục trên bản sao tách biệt. Giữ kín bản sao.
4. Trong Supabase SQL Editor, mở trang truy vấn mới, dán **toàn bộ** [1-kiem-truoc.sql](1-kiem-truoc.sql), bấm Run và lưu bảng kết quả. Nếu có `dat = false`, lỗi hoặc chưa có quản trị đang hoạt động thì dừng. Các mục mới ghi “Chưa có” trước khi nâng là bình thường khi `dat = true`.
5. Chạy toàn bộ [migration 26/12](../migrations/20261226_xem_cong_khai_va_duyet.sql) một lần. Chạy tiếp [2-kiem-sau.sql](2-kiem-sau.sql) trước khi đăng nhập lại. Không chạy thêm bản 23/12.
6. Kiểm tra mọi dòng đều đạt. So từng dòng **Dòng** và **SHA256** của cùng bảng ở hai kết quả, kể cả Auth và Storage. Phải giống hệt. Nếu mới có dang_ky thì bảng này phải trống. Cột `dat` không tự so hai lần chạy. Dòng Bucket chỉ xác nhận kho tồn tại. Mã băm Storage kiểm thông tin tệp, không kiểm nội dung ảnh.
7. Khi đạt mới đưa web mới lên Vercel. Giữ chế độ bảo trì trong lúc thử khách, tài khoản cũ, quản trị, ảnh và người chờ duyệt. Khách chỉ xem cây rút gọn. Thử cả đường dẫn ảnh trực tiếp khi đăng xuất. Đạt hết mới mở lại.

## Nếu gặp lỗi

- Nếu SQL báo lỗi trước COMMIT, chạy `ROLLBACK;` nếu phiên còn trong giao dịch lỗi. Giữ web cũ, chạy lại kiểm trước và đối chiếu bản đã lưu.
- Nếu đã COMMIT, tiếp tục ngừng ghi. Nếu chỉ lỗi web, có thể tạm quay về bản Vercel cũ, vẫn đóng đăng ký và phục hồi. Để quay lui hoàn toàn, khôi phục bản DB trước nâng cấp cùng quyền, Auth, Storage và tệp ảnh cùng thời điểm nếu cần. Kiểm lại bằng tệp 1 và thử quản trị rồi mới mở.
- Nếu đã có người ghi sau nâng cấp, sao lưu trạng thái hiện tại và nhờ đối chiếu phần phát sinh trước khi khôi phục để tránh mất dữ liệu mới.
