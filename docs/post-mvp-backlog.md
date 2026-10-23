# StudySnap — kế hoạch và trạng thái sau MVP

Cập nhật: **23/10/2026**. Đây là nguồn theo dõi công việc sau MVP hiện tại.
Tổng quan sản phẩm nằm tại [Giới thiệu StudySnap](studysnap-overview.md).

Dấu `[x]` xác nhận đúng công việc được mô tả: có code, build hoặc một kiểm tra
cụ thể đã đạt. Không đồng nghĩa mọi tính năng đã nghiệm thu trên thiết bị thật.

## 1. Trạng thái hiện tại và ưu tiên

| Hạng mục | Trạng thái hiện tại | Còn lại |
| --- | --- | --- |
| Cài đặt và lịch ôn | Đã triển khai lịch tùy chỉnh, nhắc ôn, quyền thông báo, ngôn ngữ, theme, thời gian và Dev mode | UAT iOS/Android thật, notification nền |
| Web | Có bundle web, SQLite/WASM, chọn/lưu ảnh, export, session và xác nhận thao tác | Kiểm thử xuyên suốt trên trình duyệt và API thật |
| UI | Đã xử lý các lỗi và điểm thiếu ưu tiên trong luồng học, nhóm và form ảnh | VoiceOver, chữ lớn, tương phản, bàn phím và responsive thực tế |
| Widget iPhone | Small/Medium, publisher và App Group đã triển khai; build/cài Simulator đạt | Xác nhận hiển thị sau sửa widget đen, deep link và cập nhật dữ liệu |
| Phát hành | Có cấu hình triển khai và runbook | Device UAT, signing máy thật, HTTPS/restore drill và các gate pilot |

**Ưu tiên tiếp theo:** người dùng kiểm thử widget theo [checklist iPhone](widget-iphone.md).
Sửa lỗi nhận được từ kiểm thử trước khi mở rộng widget. Các đợt tiếp theo ưu tiên
CLI/source/test; hạn chế computer use. Theo yêu cầu mới nhất, phần test giao diện
widget do người dùng thực hiện.

## 2. Cài đặt, lịch ôn và cá nhân hóa

- [x] Lối vào Cài đặt ở các tab; Dev mode và kiểm tra thời gian được tách riêng.
- [x] Bốn khoảng cách ôn tùy chỉnh: số nguyên tăng dần 1–365, mặc định 1/3/7/14.
- [x] Ảnh mới dùng mốc đầu; nhớ rõ tăng một bậc, quên về bậc đầu, mơ hồ giữ bậc
  nhưng chờ số ngày của mốc đầu. Đổi tùy chọn không sửa hạn ôn đã lưu.
- [x] Giờ nhắc HH:mm và chu kỳ nhắc lại 1–7 ngày khi chưa ôn.
- [x] Đặt cửa sổ tối đa 7 thông báo, làm mới tuần tự và hủy lịch cũ để tránh trùng.
- [x] Nút xin quyền thông báo riêng; đọc lại quyền khi quay về foreground.
- [x] Việt/Anh; kiểm tra catalog dịch và placeholder; định dạng ngày theo ngôn ngữ.
- [x] Giao diện Hệ thống/Sáng/Tối; lưu lựa chọn trên thiết bị.
- [x] Hiển thị timezone/UTC offset và ước tính lệch đồng hồ qua health API.
- [x] Timestamp lịch ôn theo UTC; khoảng ôn là N × 24 giờ, không cộng thủ công UTC+7.
- [x] Cài đặt có tải/lỗi/thử lại tại chỗ, không sửa/lưu trước khi đọc thành công.
- [x] Giữ theme, ngôn ngữ và lựa chọn server khi xóa dữ liệu học tập.
- [ ] UAT đổi múi giờ, kill/reopen app và notification nền trên máy thật.

Giờ nhắc theo múi giờ thiết bị khi đặt lịch. Cần mở app để bổ sung cửa sổ thông
báo hoặc tính lại giờ sau khi đổi múi giờ; chưa cam kết refresh nền vô hạn.

## 3. Dev mode và độ ổn định tài khoản

- [x] Bật/tắt Dev mode, lưu URL API tùy chọn và trở về mặc định của bản build.
- [x] Kiểm tra live/ready độc lập, timeout, độ trễ và đúng response envelope.
- [x] Tách URL bản nháp với URL đang áp dụng; không gửi token trong health check.
- [x] Đổi server yêu cầu xác nhận đăng xuất, hủy queue và bỏ liên kết bản chia sẻ
  local; chặn đổi khi request/refresh/đồng bộ đang chạy.
- [x] Tách lỗi đọc phiên, chưa đăng nhập và lỗi tải nhóm; lỗi mạng có nút thử lại,
  không mặc định hiện form đăng nhập hoặc danh sách nhóm rỗng.
- [x] Bắt lỗi tải nhóm sau đăng nhập; đăng xuất không gọi tải nhóm thêm lần nữa.
- [x] Refresh token giữ phiên với lỗi mạng/429/5xx; chỉ xóa khi API xác nhận
  refresh token không hợp lệ, hết hạn hoặc bị thu hồi.
- [ ] UAT login → offline → retry, token hết hạn và đổi server với API thật.
- [ ] UAT LAN Docker/HTTPS trên iOS và Android bản release.

Ready hiện kiểm tra PostgreSQL, không xác nhận toàn bộ Redis/MinIO. Dev mode
không vượt qua ATS, CORS hoặc chính sách HTTP của nền tảng.
Chi tiết tại [hướng dẫn developer](developer-local-setup.md).

## 4. Web và UI

- [x] Lệnh dev/build web; Metro nhận WASM và header COOP/COEP cho SQLite worker.
- [x] Không gọi API native đổi Appearance trên web; web chỉnh được khoảng ôn
  mà không phụ thuộc quyền thông báo native.
- [x] Chọn JPEG/PNG/WebP tối đa 20 MB; không bắt buộc có camera để chọn ảnh.
- [x] Lưu ảnh web dạng data URL trong SQLite, tránh mất blob URL sau reload;
  cùng bytes ảnh có định danh lưu riêng.
- [x] Chuẩn hóa MIME khi đọc ảnh đã persist/gửi multipart, giữ bytes và filename.
- [x] Session web dùng sessionStorage, giữ qua reload trong tab; export metadata
  không chứa URI/base64 ảnh. Có hộp xác nhận hủy/xóa rõ ràng.
- [x] Thư viện/Ôn tập/Tiến độ có component tải/lỗi/thử lại chung; bỏ kết quả đọc cũ.
- [x] Chặn bấm đánh giá liên tiếp trong lúc ghi lượt ôn; giữ thẻ nếu ghi thất bại.
- [x] Lịch Tiến độ giữ 8 hàng × 7 cột co giãn.
- [x] Form ảnh dùng bố cục cuộn chung, keyboard inset iOS, safe area modal;
  bổ sung nhãn, trạng thái disabled/busy và các vùng chạm ưu tiên tối thiểu 48.
- [x] Bảng chọn nhóm cuộn được, có nút Đóng; bấm Chia sẻ không mở nhầm chi tiết.
- [ ] Xác nhận SQLite persist sau reload và chuỗi chọn ảnh → lưu → Library →
  review → export → hủy/xác nhận xóa trên trình duyệt.
- [ ] Xác nhận điều hướng Cài đặt và camera web; phiên trước công cụ UI bị treo,
  chưa đủ bằng chứng kết luận lỗi điều hướng. Camera từng báo “Unable to play media”.
- [ ] UAT multipart/chia sẻ nhóm với API thật trên web.
- [ ] Kiểm tra responsive, bàn phím, hai theme/ngôn ngữ, VoiceOver và chữ lớn.
- [ ] Đo quota/hiệu năng thư viện ảnh web lớn; chưa coi web tương đương mobile.
- [ ] Hoàn thiện bộ nút/thẻ/typography chung và mockup trước thay đổi UI diện rộng.

Không có website riêng: web là một đích build của client Expo hiện tại.
Nhắc ôn nền chỉ hỗ trợ iOS/Android; session web không tương đương SecureStore.

## 5. Widget iPhone

- [x] Phạm vi v1: Small/Medium, số ảnh đến hạn tại thời điểm entry, mở Chụp/Ôn tập.
  Không hiện ảnh, môn học, ghi chú, ID ảnh, tài khoản hoặc URL máy chủ.
- [x] Expo SDK 57 với expo-widgets 57.0.27 và Expo UI 57.0.26.
- [x] Config plugin tạo extension `app.studysnap.mobile.widgets`, App Group
  `group.app.studysnap.mobile`; prebuild lặp lại không tạo target trùng.
- [x] Snapshot chỉ đọc hạn ôn/số lượng, tính cả thẻ vượt giới hạn 10 của một lượt ôn.
- [x] Timeline mỗi giờ trong 24 giờ, entry cuối hiển thị dữ liệu cũ thay cho count.
- [x] Publisher iOS tuần tự sau capture/review/delete, foreground và đổi ngôn ngữ.
- [x] Xóa toàn bộ dữ liệu thay timeline bằng snapshot rỗng; vẫn thử xóa file ảnh
  nếu cập nhật widget gặp lỗi.
- [x] Sửa shell quoting của script bundle bằng pnpm patch/config plugin cho đường
  dẫn có khoảng trắng; thay đổi được lưu trong repo.
- [x] Build Release Simulator thành công, đóng gói cả extension và widget JS bundle.
- [x] Người dùng đã thấy widget được triển khai trong Simulator, nhưng báo nền đen.
- [x] Log xác nhận `client is not entitled`: bản build tắt signing không có quyền
  App Group lúc chạy. Đã rebuild ad-hoc với signing bật và cài lại.
- [x] Kiểm tra chữ ký, entitlement nhúng trong Mach-O của app/extension, bundle;
  Simulator đã cấp shared container đúng. Gate: `scripts/verify-widget-app.py`.
- [ ] Người dùng xác nhận widget hiển thị số/nội dung sau bản sửa.
- [ ] UAT Small/Medium, rỗng/có ảnh, capture/review/delete, stale/offline, hai ngôn
  ngữ/theme và deep link cold/warm start.
- [ ] App Group/provisioning/team và build/nghiệm thu trên iPhone thật.

Bản sửa đã cài trên iPhone 17 Pro Simulator (iOS 26.3). Mở StudySnap một lần để
khởi tạo timeline trong shared container mới; nếu còn cache đen thì gỡ widget
và thêm lại. **Chưa coi lỗi hiển thị đã nghiệm thu chỉ từ kiểm tra CLI.**

Chi tiết hợp đồng dữ liệu, giới hạn cập nhật và cách test nằm tại
[widget-iphone.md](widget-iphone.md). Chưa triển khai widget Android.

## 6. Bằng chứng kiểm chứng và gate phát hành

Các kết quả gần nhất trong phiên phát triển, không phải một lần chạy mới khi sửa docs:

| Kiểm tra | Kết quả / giới hạn |
| --- | --- |
| Typecheck client/server | Đạt |
| Unit test | 46 client + 2 server đạt |
| Web export | Đạt; không thay cho UAT trình duyệt |
| iOS export và Xcode Release Simulator build | Đạt; bản sửa đã bật ad-hoc signing |
| Widget packaging gate | App/extension có quyền App Group và bundle, shared container được cấp |
| Android export | Đã đạt ở đợt trước widget; không phải APK/UAT mới nhất |
| UI widget sau sửa | Chờ người dùng xác nhận |
| Máy thật / pilot production | Chưa nghiệm thu |

- [ ] UAT camera, quyền, SQLite migration, thiếu dung lượng, export và xóa dữ liệu
  trên ít nhất một iPhone và một Android thật.
- [ ] Xác nhận delivery thông báo khi app đóng, timezone và khởi động lại.
- [ ] QA giao diện và Social/web còn mở ở các mục trên.
- [ ] Signing/distribution iOS, HTTPS thực tế và restore drill môi trường riêng.
- [ ] Monitoring không chứa dữ liệu cá nhân, retention policy và chuẩn bị pilot.

Gate chi tiết: [MVP readiness](mvp-readiness.md) (bản đánh giá gốc ngày 16/10/2026).
Chưa tuyên bố pilot-ready hoặc đã triển khai production từ việc có code/build.

## 7. Mốc phát triển để tiếp nối

- **21/10:** cài đặt lịch ôn, Dev mode, theme, quyền thông báo và kiểm tra thời gian;
  Simulator đã thử theme Tối và cấp quyền thông báo, chưa xác nhận delivery nền.
- **22/10:** ngôn ngữ Việt/Anh và adapter web; test client tăng tới 33. Kiểm thử
  browser dừng do công cụ timeout/noWindowsAvailable; không đánh dấu UAT đạt.
- **23/10:** sửa MIME ảnh web; UI tải/lỗi/retry; ổn định tài khoản/refresh;
  form ảnh; retry Cài đặt; snapshot/publisher/widget native; test client tới 46.
  Hoàn tất build/cài Simulator và sửa App Group signing sau phản hồi widget đen.

Các thay đổi đang nằm trong working tree, chưa được phiên này commit/deploy.
Thư mục native local cũ được giữ nguyên; build widget dùng bản sao tạm.
