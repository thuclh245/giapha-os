# Đối chiếu bản đang chạy với bản mới

Phạm vi là mã trong `../ban-cu` và bản làm việc, gồm cả tên bảng truyền qua biến khi xuất, nhập và tính thứ bậc. Đây là đối chiếu tĩnh. Không có kết nối tới máy chủ thật. Mốc chuẩn để nâng là **toàn bộ** `../ban-cu/docs/schema.sql` trên cùng dự án Supabase.

## Hai web dùng chéo cơ sở dữ liệu

| Tổ hợp | Kết quả theo mã |
| --- | --- |
| Web cũ, DB mới | Tài khoản đang hoạt động vẫn đọc, biên tập và quản trị theo vai cũ. Giữ tham số 5 RPC cũ, các trường mới trong kết quả chỉ nối thêm. Không tương thích đầy đủ. `../ban-cu/app/login/page.tsx:71` chỉ gửi email và mật khẩu nên đăng ký thành tài khoản khóa, không có đơn. Trang cũ chặn ở `app/dashboard/layout.tsx:24`, không duyệt được đơn mới bằng nút mở khóa. Không dùng phục hồi cũ vì `../ban-cu/app/actions/data.ts:468` xóa người, làm mất liên kết tài khoản mới. |
| Web mới, DB cũ | Khách và người chưa kích hoạt lỗi khi gọi `gia_pha_cong_khai` tại `utils/gia-pha.ts:11`. Tài khoản hoạt động còn đọc được bảng cũ. `components/DashboardHeader.tsx:16` thiếu `dang_ky`, danh sách quản trị thiếu thông tin đơn và người liên kết. Không có RPC duyệt và hồ sơ cá nhân. Phục hồi thiếu RPC nếu chưa có bản 23/12. **Nguy hiểm nhất** là đăng ký mới gửi thông tin ở `components/trang-chu/LoginForm.tsx:51` nhưng trigger cũ tự cho hoạt động, bỏ qua duyệt. RLS cũ cũng không xét trạng thái khóa ở các hàm kiểm vai. |
| Web mới, DB mới | Dùng sau khi kiểm tra quyền, mã băm và xử lý quyền đọc tệp ảnh. Tài khoản cũ giữ nguyên vai và trạng thái, chưa có liên kết sẽ chưa dùng được Hồ sơ của tôi. |

**Thứ tự** — tạm ngừng ghi và đăng ký, sao lưu, kiểm trước, nâng DB, kiểm sau, triển khai web mới, thử đăng nhập cũ rồi mới mở lại. RPC công khai có hiệu lực ngay khi DB đổi, kể cả khi web cũ còn chạy. Cần chốt phạm vi công khai trước khi chạy SQL.

## Các tệp SQL và dấu hiệu nhận biết

Không xác nhận được tệp nào đã chạy thật. Sổ `supabase_migrations.schema_migrations` nếu có chỉ đối chiếu được mã phiên bản. SQL Editor có thể không ghi sổ, cài nguyên schema cũng tạo được cùng dấu hiệu. Hai tệp 23/12 trùng mã ngày nên xem từng dấu hiệu riêng.

| Tệp trong docs/migrations | Bản cũ và cách xử lý |
| --- | --- |
| 20260312015736_add_lunar_death_date | Có ở cả hai. Thêm 3 cột âm lịch kiểu smallint. Schema cũ đã có cả 3 kiểu integer. Bản 26/12 mở rộng smallint thành integer, không đổi giá trị. |
| 20260320230020_add_editor_permission | Có ở cả hai. Hàm is_editor và 6 policy ghi người, quan hệ đã trong schema cũ. Tệp này không thêm giá trị editor vào enum. |
| 20260524_add_gallery | Có ở cả hai. Bảng gallery_items, bucket gallery và các policy đã trong schema cũ. |
| 20261223_import_gia_pha | Chỉ bản mới. Bản 26/12 đã gồm hàm này, thay xóa toàn bộ người bằng giữ mã còn trong tệp và cập nhật tại chỗ. Không chạy bản 23 sau bản 26. |
| 20261223_quyen_anh_dai_dien | Chỉ bản mới. Giới hạn ghi avatars cho quản trị và biên tập đang hoạt động. Bản 26 thay bằng chính sách bên dưới. |
| 20261226_xem_cong_khai_va_duyet | Chỉ bản mới. Một giao dịch, có thể chạy lại trên nền chuẩn. Thay kiểu trả về bằng cách gỡ đúng hàm và kiểu, không CASCADE. Nếu có phụ thuộc khác sẽ dừng. |

Không chạy lại tuần tự các tệp cũ vì lệnh tạo cột, bảng và policy có thể trùng. Nếu thiếu nền hãy đối chiếu trên bản sao và chỉ bổ sung phần thiếu trước khi nâng. `docs/seed.sql` và `docs/danger/delete_all_schema.sql` giống bản cũ, có lệnh phá dữ liệu. Không dùng hai tệp này để nâng cấp.

## Bảng, cột và truy vấn

Các cột liệt kê dưới đây giữ nguyên trừ phần có ghi thêm. Mã id của các bảng cũ là uuid, thời gian created_at và updated_at là timestamptz. Các bảng cũ có cả hai mốc, riêng gallery_items chỉ có created_at. Các trường ngày tách rời, đời và thứ tự là integer. Ba enum giữ nguyên cả thứ tự.

| Bảng | Cột và cách dùng của hai phiên bản |
| --- | --- |
| profiles | id nối auth.users, role user_role_enum (admin, editor, member), is_active boolean. Thêm person_id uuid cho phép trống, tham chiếu persons.id ON DELETE SET NULL, chỉ mục duy nhất profiles_person_unique khi khác NULL. Middleware và utils/supabase/queries đọc trạng thái và hồ sơ. Không tự ghép bằng tên hoặc email. |
| persons | full_name, other_names, avatar_url, note dạng text. gender gender_enum (male, female, other). birth_year/month/day, death_year/month/day, death_lunar_year/month/day, birth_order, generation. is_deceased, is_in_law boolean. Trang chính, lịch, thống kê, danh sách, xưng hô, chi, hồ sơ cũ đọc trực tiếp. Bản mới gom đọc vào utils/gia-pha.ts, phân trang 500 theo birth_year rồi id. MemberForm, RelationshipManager, pha-he/CuTo, pha-he/hoSo, utils/thu-bac và actions/member vẫn dùng bảng này. |
| relationships | type relationship_type_enum (marriage, biological_child, adopted_child), person_a và person_b uuid nối persons, note text. Giữ hai khóa ngoại cho truy vấn lồng persons!person_a và persons!person_b, cấm tự nối, duy nhất theo (person_a,person_b,type) cho upsert. Bản mới phân trang theo created_at rồi id. Không sửa loại quan hệ trong DB. |
| person_details_private | Khóa person_id uuid nối persons, phone_number, occupation, current_residence dạng text. Các trang hồ sơ, MemberForm và xuất dữ liệu dùng trực tiếp cho quản trị. Tự xem và sửa qua hai RPC riêng. |
| custom_events | name, content, location dạng text, event_date date, created_by uuid mặc định auth.uid() nối profiles. Lịch, CustomEventModal, xuất và phục hồi cùng dùng. |
| gallery_items | title, description, image_url dạng text, event_date date, created_by uuid nối auth.users. Trang gallery, UploadModal và GalleryGrid đọc, thêm, sửa, xóa. Không có trong bản xuất gia phả. |
| dang_ky (mới) | user_id uuid khóa chính nối auth.users ON DELETE CASCADE, vai text chỉ con hoặc dau_re, ho_ten và ten_lien_quan text, created_at timestamptz. DashboardHeader đếm đơn, danh sách lấy qua get_admin_users. |

Giữ 12 chỉ mục tra cứu cũ (3 quan hệ, 5 người, 2 tài khoản, 2 việc họ), khóa chính và ràng buộc cũ. `app/actions/data.ts` hai bản đọc động persons, relationships, person_details_private, custom_events. Bản mới gửi một payload thay cho nhiều lệnh xóa và chèn. `utils/thu-bac.ts` đọc động persons, relationships và ghi generation, is_in_law, birth_order. Các lệnh thử trong `scripts/xem-thu` dùng máy chủ giả, không tạo thêm bảng thật.

## Quyền, trigger và hàm

- Bản cũ cấp ALL cho anon, authenticated, service_role, kể cả quyền TRUNCATE không chịu RLS. Bản mới thu hồi quyền trực tiếp của PUBLIC, anon và authenticated trên 7 bảng ứng dụng rồi chỉ cấp authenticated quyền đọc profiles, dang_ky và đọc/ghi 5 bảng còn lại theo RLS. Không có quyền tự sửa role, is_active, person_id. Quyền mặc định cũ cho đối tượng tạo sau vẫn rộng, cần kiểm riêng nếu thêm bảng hoặc hàm. Không đưa service_role xuống trình duyệt.
- RLS bật trên 7 bảng. profiles và dang_ky chỉ đọc dòng của mình hoặc quản trị đang hoạt động. persons, relationships cho tài khoản hoạt động đọc, quản trị và biên tập ghi. person_details_private chỉ quản trị hoạt động được truy vấn trực tiếp. custom_events và gallery_items yêu cầu hoạt động, khi thêm phải đúng người tạo, khi sửa/xóa phải là người tạo hoặc quản trị. Trước đây thư viện cho cả khách đọc.
- Năm trigger tr_*_updated_at dùng handle_updated_at giữ nguyên. Trên auth.users, on_auth_user_created_confirm gọi handle_first_user_confirmation trước khi thêm, on_auth_user_created gọi handle_new_user sau khi thêm. Cùng khóa giao dịch khi xét tài khoản đầu tiên. Dự án trống vẫn tự xác nhận và cấp quản trị cho người đầu tiên, phải tự tạo người này trước khi mở đăng ký. Từ người thứ hai tạo member chưa hoạt động, chỉ tạo đơn nếu đủ metadata hợp lệ. Thêm tr_giu_admin_cuoi gọi giu_admin_cuoi để chặn hạ vai, khóa, xóa quản trị hoạt động cuối cùng, kể cả xóa dây chuyền từ Auth.
- Các hàm SECURITY DEFINER dùng search_path=pg_catalog, chỉ rõ schema cho bảng và hàm ngoài. Các hàm trigger không mở quyền gọi cho vai web. is_admin(), is_editor() kiểm cả auth.uid() và trạng thái, is_thanh_vien() mới kiểm hoạt động. Chỉ RPC công khai mở cho anon. Các RPC khác chỉ cấp authenticated và tự kiểm quyền.
- `gia_pha_cong_khai()` trả JSON có id, full_name, gender, birth_order, generation, is_in_law, is_deceased theo cờ hoặc dữ liệu ngày mất đã ghi khác 0, note chỉ còn số chi và dấu đầu chi. Không dựa vào tuổi. Quan hệ chỉ có id, type, person_a, person_b, ẩn loại nuôi trên bản công khai. Không trả ngày, ảnh, tên khác, ghi chú gốc, điện thoại, nghề, nơi ở, email hoặc đơn.
- `get_admin_users()` vẫn trả admin_user_data gồm id uuid, email text, role user_role_enum, created_at timestamptz, is_active boolean. Thêm person_id uuid và vai, ho_ten, ten_lien_quan text. Cùng `set_user_role(uuid,text)`, `set_user_active_status(uuid,boolean)`, `delete_user(uuid)`, `admin_create_user(text,text,text,boolean)` chỉ dùng cho quản trị hoạt động. Không tự hạ vai, khóa, xóa, không đổi vai hay mở khóa thay cho duyệt đơn. Giữ pgcrypto trong extensions để tạo mật khẩu.
- `duyet_dang_ky(uuid,uuid)` gắn tài khoản đang chờ với người có sẵn. `them_va_duyet(uuid,uuid,text)` thêm người và quan hệ rồi duyệt cùng giao dịch. Cả hai chỉ quản trị hoạt động, dùng chung khóa với đổi quyền. `ho_so_cua_toi()` và `sua_ho_so_cua_toi(jsonb)` lấy người từ tài khoản hoạt động, chỉ sửa ngày sinh, tên khác, ảnh đúng thư mục và ba trường riêng.
- `import_gia_pha(jsonb)` là SECURITY INVOKER, chỉ quản trị hoạt động, kiểm dữ liệu rồi khóa 4 bảng. Đây là phục hồi thay thế. Không được gọi trong quá trình nâng cấp.
- Storage giữ hai bucket avatars và gallery, không ghi lại tệp hoặc URL cũ. Đổi 8 policy storage.objects. Chỉ tài khoản hoạt động được liệt kê. Trước đây ai đăng nhập cũng ghi được avatars, nay quản trị, biên tập hoặc chủ hồ sơ đang hoạt động trong thư mục person_id của mình. Gallery cho người hoạt động tải lên, chỉ owner hoặc quản trị đang hoạt động sửa/xóa.

## Cần chủ nhà và người triển khai quyết định

- **CHẶN PRODUCTION** nếu phải giữ ảnh riêng. Cả hai schema khởi tạo bucket public. Policy storage.objects không ngăn tải bằng URL công khai đã biết. `components/MemberForm.tsx:559`, `components/HoSoToi.tsx:87`, `utils/supabase/storage.ts:25` dùng getPublicUrl và RPC sửa hồ sơ kiểm đường dẫn public. Đổi riêng cờ bucket sẽ làm hỏng hiển thị. Cần chuyển đồng bộ cách truy cập ảnh có xác thực, kiểm URL cũ và xử lý bộ nhớ đệm. Chưa đổi bucket hoặc web.
- **CHẶN PRODUCTION** nếu chưa xác nhận được quản trị đăng nhập được, có dòng kiểm tra sai, khác mã băm, thiếu bản sao có thể khôi phục hoặc thử Docker chưa đạt. Cờ is_active chưa chứng minh đăng nhập Auth thành công.
- **NÊN LÀM** rà người dùng cũ vì trigger cũ tự kích hoạt tất cả. Tài khoản cũ không có đơn không được tự gắn người. `components/AdminUserList.tsx:189` phân nhóm theo vai trong đơn. Cần quyết định cách xác nhận liên kết cũ. `admin_create_user` vẫn ghi auth.users trực tiếp, không tạo auth.identities trong mã. Thử đăng nhập trên môi trường thử dùng Supabase Auth thật.
- **NÊN LÀM** kiểm cách hiển thị quan hệ nuôi. `utils/gia-pha.ts:66` đọc toàn bộ quan hệ cho tài khoản hoạt động trước khi `utils/nguoi-xem.ts` lọc. API bảng vẫn trả loại gốc cho thành viên. RLS không phân biệt trang đang mở.
- **NÊN LÀM** chốt phạm vi phục hồi. `app/actions/data.ts:112` bỏ mã quan hệ, dòng 123 bỏ người tạo việc họ. RPC tạo lại quan hệ, gán người tạo mới và xóa người không có trong bản nhập, làm trống liên kết tương ứng. Không dùng bản JSON của web để quay lui DB. Xóa tài khoản còn được tham chiếu bởi custom_events hoặc gallery_items có thể gặp lỗi khóa ngoại, nên khóa tài khoản nếu cần giữ lịch sử.
- **NHỎ** máy chủ giả ở `scripts/xem-thu/kiem.mjs:62` mong khách đọc profiles nhận mảng rỗng. SQL thu hồi SELECT của khách nên truy vấn trực tiếp sẽ bị từ chối. Cả hai đều không trả dữ liệu. Web mới gọi RPC công khai cho khách.
