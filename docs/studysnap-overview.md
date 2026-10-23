# StudySnap — giới thiệu ứng dụng và chức năng hiện có

Cập nhật: **23/10/2026**. Tài liệu mô tả những gì đã được xây dựng trong mã nguồn
hiện tại; các giới hạn kiểm thử và phần chưa hoàn thiện được nêu riêng.

## 1. StudySnap là gì?

StudySnap là ứng dụng giúp người học biến ảnh bài giảng, bảng viết hoặc ghi chép
thành nội dung có lịch ôn tập. Thay vì chỉ lưu ảnh rồi quên xem lại, người dùng
được tổ chức thư viện, nhắc ôn và tự đánh giá mức độ nhớ qua từng lần học.

Ứng dụng hướng tới sinh viên và người học có thói quen chụp lại kiến thức.
Luồng sử dụng chính là **chụp → ghi môn/ghi chú → ôn theo lịch → theo dõi tiến độ**.
Khi cần học cùng nhau, người dùng có thể chủ động chia sẻ ảnh vào nhóm.

StudySnap ưu tiên dữ liệu trên thiết bị: chụp, thư viện, lịch ôn và tiến độ không
đòi hỏi tài khoản. Đăng nhập và kết nối server phục vụ các chức năng nhóm học.

## 2. Luồng sử dụng điển hình

1. Chụp nội dung cần học; trên web có thể chọn ảnh từ máy.
2. Xem trước, nhập môn học và ghi chú tùy chọn rồi lưu.
3. Tìm lại ảnh trong Thư viện, chỉnh môn/ghi chú khi cần.
4. Khi ảnh đến hạn, vào Ôn tập: tự nhớ lại, chọn mức tự tin, lật ảnh và đánh giá.
5. Xem Tiến độ để theo dõi hoạt động và mức độ nhớ; tùy chỉnh lịch/nhắc ôn.
6. Nếu bật tính năng nhóm, đăng nhập và chọn ảnh muốn chia sẻ với thành viên khác.

## 3. Các chức năng đã triển khai

### Chụp và lưu nội dung học tập

- Xin quyền camera, chụp, xem trước, chụp lại và lưu ảnh.
- Gắn môn học, ghi chú tùy chọn; nhớ tên môn gần nhất.
- Ảnh gốc trên mobile được lưu trong vùng riêng của ứng dụng, metadata trong SQLite.
- Web cho chọn JPEG/PNG/WebP tối đa 20 MB và lưu ảnh vào SQLite dưới dạng data URL.
- Có xử lý trạng thái camera chưa sẵn sàng/lỗi và thông báo khi chưa lưu được ảnh.

### Thư viện cá nhân

- Nhóm ảnh theo ngày, lọc theo môn và tìm trong môn/ghi chú.
- Xem ảnh chi tiết, sửa môn học/ghi chú và xóa ảnh kèm lịch ôn liên quan.
- Có xác nhận trước thao tác xóa, trạng thái tải/lỗi và thử lại.
- Form ảnh cuộn được, có nhãn trợ năng, vùng chạm và xử lý bàn phím/safe area.

### Ôn tập và lịch ôn tùy chỉnh

Trước khi xem lại ảnh, người dùng chọn mức tự tin từ 1 đến 5 và dành tối thiểu
3 giây để nhớ lại. Sau khi lật ảnh, đánh giá bằng **Quên / Mơ hồ / Nhớ**.

| Đánh giá | Cách tính lần ôn tiếp theo |
| --- | --- |
| Nhớ | Tăng một bậc, tối đa bậc cuối |
| Quên | Trở về bậc đầu |
| Mơ hồ | Giữ bậc hiện tại, nhưng chờ khoảng thời gian của mốc đầu |

Bốn mốc mặc định là 1/3/7/14 ngày; có thể đổi thành bốn số nguyên tăng dần
trong khoảng 1–365. Thay đổi áp dụng cho ảnh mới và lần đánh giá tiếp theo,
không tính lại hạn ôn đã lưu. Khoảng ngày được tính bằng thời gian thực N × 24 giờ.

Mỗi lần đọc hàng đợi lấy tối đa 10 ảnh đến hạn; đây **không phải hạn mức 10 ảnh
mỗi ngày**. Có chặn bấm đánh giá lặp trong lúc lưu và giữ thẻ nếu ghi thất bại.

### Nhắc ôn và tiến độ

- Chọn giờ nhắc, bật/tắt thông báo và nhắc lại sau 1–7 ngày khi chưa ôn.
- Xin quyền thông báo riêng và đọc lại trạng thái quyền khi quay về ứng dụng.
- Đặt trước tối đa 7 thông báo, làm mới theo các sự kiện học tập và foreground.
- Hiển thị số thẻ đến hạn, số lượt ôn tuần này, tỉ lệ nhớ và độ hiệu chỉnh.
- Lịch hoạt động 8 tuần và chuỗi ngày mềm cho phép một ngày nghỉ trong chuỗi.

Độ hiệu chỉnh phản ánh mức khớp giữa tự tin trước khi lật ảnh và đánh giá sau
khi xem lại. Đây là số liệu tự đánh giá hỗ trợ học tập, không phải điểm kiểm tra.

### Cài đặt và quyền riêng tư

- Ngôn ngữ Việt/Anh; giao diện Hệ thống/Sáng/Tối, lưu lựa chọn trên thiết bị.
- Chỉnh khoảng ôn, giờ nhắc, chu kỳ nhắc lại và quản lý quyền thông báo.
- Hiển thị múi giờ/UTC offset, kiểm tra độ lệch đồng hồ so với server.
- Xuất metadata và lịch sử ôn ra JSON; **không xuất kèm bytes ảnh gốc**.
- Xóa dữ liệu học tập trên thiết bị; giữ ngôn ngữ, theme và lựa chọn server.
- Xóa toàn bộ dữ liệu local không đồng nghĩa xóa các bản đã chia sẻ trên server.

### Tài khoản và nhóm học

Các chức năng Social xuất hiện khi bản build bật `EXPO_PUBLIC_ENABLE_SOCIAL=true`.

- Đăng ký, đăng nhập, đăng xuất và xóa tài khoản server với xác nhận mật khẩu.
- Tạo nhóm, tạo/thu hồi mã mời, tham gia nhóm, xem thành viên và bảng tin.
- Rời nhóm; chủ nhóm quản lý thành viên và giải tán nhóm theo phân quyền.
- Chọn ảnh local để chia sẻ; có hàng đợi lưu trong SQLite và cơ chế thử lại.
- Nén/loại metadata trước upload; server kiểm tra ảnh, tạo thumbnail và lưu private.
- Xem ảnh nhóm bằng URL có thời hạn; ảnh nhóm không tự nhập vào thư viện cá nhân.
- Báo cáo nội dung; người đăng/chủ nhóm gỡ ảnh theo quyền. Có mapping giữa ảnh
  local và các bản chia sẻ, cùng queue gỡ bản server khi xóa ảnh local.
- Lỗi tải nhóm/mạng được phân biệt với trạng thái chưa đăng nhập; refresh token
  không xóa phiên chỉ vì lỗi mạng hoặc server tạm thời.

Phía server có **API quản trị báo cáo**: xem hàng đợi, xem media có audit và xử lý
REMOVE/DISMISS. Chưa có dashboard quản trị riêng được triển khai trong client.

### Dev mode cho phát triển và kiểm thử

Người dùng có thể chọn URL API khác, kiểm tra kết nối live/ready và quay về URL
mặc định. URL thử và URL đang áp dụng được hiển thị riêng. Khi đổi server, app
xác nhận đăng xuất/hủy trạng thái đồng bộ và chặn đổi nếu đang có tác vụ liên quan.

Health check không gửi token; kết quả ready hiện phản ánh PostgreSQL. Dev mode
không tự bỏ qua chứng chỉ HTTPS, CORS hoặc chính sách mạng của hệ điều hành.

### Widget iPhone

Widget Small/Medium đã có code, build Release và được cài trên Simulator.
Nội dung gồm số ảnh đến hạn và lối mở Chụp/Ôn tập; Medium thêm thời điểm cập nhật.
Widget không chứa ảnh, ghi chú, tên môn hay thông tin tài khoản.

App gửi dữ liệu qua App Group sau khi tạo/xóa ảnh, ôn bài, quay lại foreground
và đổi ngôn ngữ. Timeline chuẩn bị theo giờ trong 24 giờ, sau đó hiển thị trạng
thái dữ liệu cũ. Số lượng chính xác tại thời điểm entry; không phải bộ đếm realtime.

Người dùng đã thấy widget xuất hiện nhưng từng báo màn hình đen. Log xác nhận
thiếu App Group entitlement do build Simulator tắt signing; đã build/cài lại với
ad-hoc signing và kiểm tra quyền/container bằng CLI. **Hiển thị sau bản sửa vẫn
chờ người dùng xác nhận**, chưa coi widget đã nghiệm thu hoàn toàn.

## 4. Nền tảng và kiến trúc hiện tại

| Thành phần | Công nghệ / vai trò |
| --- | --- |
| Client | Expo SDK 57, React Native, TypeScript, Expo Router; mobile và web dùng chung dự án |
| Dữ liệu học cá nhân | SQLite và file ảnh private trên mobile; SQLite/data URL trên web |
| API | NestJS, kiểm tra input, response envelope, trace ID, health và rate limit |
| Dữ liệu server | PostgreSQL/Prisma cho tài khoản, phiên, nhóm, chia sẻ và báo cáo |
| Lưu ảnh chia sẻ | MinIO/S3-compatible private storage, thumbnail và URL có thời hạn |
| Xác thực | JWT access token, refresh token rotation/reuse detection; SecureStore native, sessionStorage web |
| Widget iOS | expo-widgets, Expo UI, WidgetKit extension và App Group |
| Vận hành | Docker Compose, Redis, Caddy HTTPS và script backup/restore đã có cấu hình |

Luồng cá nhân hoạt động không cần mạng sau khi app khởi tạo được dữ liệu local.
Social cần server; việc có hàng đợi upload không có nghĩa toàn bộ thư viện cá nhân
được tự đồng bộ hoặc sao lưu lên cloud.

## 5. Mức hoàn thiện và giới hạn

- **Đã triển khai:** luồng học cá nhân, Social/API quản trị, cá nhân hóa, adapter web
  và widget iOS. Một số chức năng còn cần kiểm chứng bằng tình huống thực tế.
- **Đã kiểm chứng gần nhất:** typecheck, 46 test client + 2 test server, web export,
  iOS Simulator Release build và kiểm tra đóng gói/quyền App Group.
- **Còn QA:** widget sau sửa, camera/notification nền trên máy thật, bàn phím,
  VoiceOver, responsive, SQLite reload trên web và Social với API thật.
- **Web chưa tương đương mobile:** không có nhắc ôn nền; dữ liệu phụ thuộc quota
  trình duyệt; session giữ theo tab. Camera web chưa qua UAT đầy đủ.
- **Chưa triển khai:** widget Android, OCR/AI tạo nội dung học, đồng bộ toàn bộ
  thư viện cá nhân giữa thiết bị và xuất ảnh gốc trong gói JSON.
- **Chưa tuyên bố sẵn sàng phát hành/pilot:** cần device UAT, signing iPhone thật,
  kiểm thử môi trường HTTPS, restore drill và các gate vận hành.

## 6. Tài liệu liên quan

- [Backlog và checklist sau MVP](post-mvp-backlog.md): trạng thái công việc hiện tại.
- [Widget iPhone](widget-iphone.md): hợp đồng dữ liệu, đóng gói và checklist test.
- [Hướng dẫn developer](developer-local-setup.md): chạy server/client và Simulator.
- [Kiến trúc và triển khai](studysnap-implementation-guide.md): thiết kế và runbook.
- [Đánh giá MVP gốc](mvp-readiness.md): đánh giá ngày 16/10/2026 và gate pilot.
- [OpenAPI](../contracts/openapi.yaml): hợp đồng API.
