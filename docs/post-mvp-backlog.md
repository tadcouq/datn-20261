# StudySnap — backlog bổ sung sau MVP

Ngày ghi nhận: 20/10/2026.

Trạng thái: ghi nhận yêu cầu và chuẩn bị triển khai; chưa phải các tính năng đã
hoàn thành. Ba hạng mục dưới đây dành cho giai đoạn tiếp theo sau MVP.

## 1. Hoàn thiện cài đặt ứng dụng và cá nhân hóa lịch ôn

- [ ] Hoàn thiện màn hình Cài đặt với lối truy cập rõ ràng trong ứng dụng.
- [ ] Cho người dùng chọn giờ ôn/nhắc ôn hằng ngày và bật/tắt thông báo.
- [ ] Cho người dùng chỉnh khoảng cách giữa các lần ôn: sau bao lâu nội dung
  được đưa ra ôn lại.
- [ ] Làm rõ hai tùy chọn riêng: khoảng cách ôn lại nội dung và thời gian nhắc
  lại khi người dùng chưa ôn; chốt hành vi trước khi triển khai.
- [ ] Lưu tùy chọn trên thiết bị, giữ lại sau khi đóng/mở ứng dụng.
- [ ] Quy định cách áp dụng thay đổi cho lịch hiện có, cập nhật thông báo đã
  đặt và tránh tạo thông báo trùng.
- [ ] Thiết kế trạng thái chưa cấp quyền thông báo; kiểm tra đổi múi giờ,
  ứng dụng chạy nền và khởi động lại trên thiết bị thật.

Điểm xuất phát: tài liệu MVP hiện ghi nhận giờ nhắc cơ bản và lịch ôn
1/3/7/14 ngày. Cần rà soát phần đã có trước khi mở rộng, đặc biệt khả năng
người dùng tìm và chỉnh các tùy chọn ngay trong giao diện.

## 2. Chuẩn bị xây dựng widget — ưu tiên iPhone

- [ ] Chốt nội dung, kích thước và thao tác của widget phiên bản đầu.
  Gợi ý để thảo luận: số thẻ đến hạn hôm nay và lối mở nhanh vào Ôn tập;
  nội dung này chưa được chốt.
- [ ] Chuẩn bị thiết kế widget phù hợp với giao diện ứng dụng.
- [ ] Khảo sát và chọn cách tích hợp WidgetKit/Widget Extension vào dự án Expo,
  bảo đảm cấu hình được tái tạo khi prebuild.
- [ ] Thiết kế dữ liệu chia sẻ giữa ứng dụng và widget, cơ chế cập nhật và
  deep link đến màn hình phù hợp.
- [ ] Xác định hành vi khi chưa có dữ liệu, đã ôn xong, dữ liệu cũ hoặc offline;
  cân nhắc quyền riêng tư của nội dung hiển thị ngoài ứng dụng.
- [ ] Lập kế hoạch kiểm thử thêm widget, cập nhật dữ liệu và mở app từ widget
  trên iPhone Simulator, sau đó trên iPhone thật.

Điểm xuất phát: bản iOS hiện tại chỉ có target ứng dụng, chưa có Widget
Extension được đóng gói. iPhone là nền tảng triển khai đầu tiên; Android
được xem xét ở giai đoạn sau.

## 3. Chuẩn bị thiết kế và trau chuốt UI ứng dụng

- [ ] Rà soát các màn hình và luồng chính: Chụp, Thư viện, Ôn tập, Tiến độ,
  Nhóm, tài khoản và Cài đặt.
- [ ] Xác định các điểm chưa nhất quán hoặc khó sử dụng và lập danh sách ưu tiên.
- [ ] Chuẩn hóa màu sắc, typography, khoảng cách, icon, nút, thẻ và thanh điều hướng.
- [ ] Thiết kế đầy đủ trạng thái trống, tải, lỗi, offline và yêu cầu quyền.
- [ ] Chuẩn bị wireframe/mockup cho các luồng chính, thống nhất hướng thiết kế
  trước khi thay đổi diện rộng.
- [ ] Kiểm tra safe area, bàn phím, độ tương phản, cỡ chữ và vùng chạm trên iPhone;
  giữ tính nhất quán khi mở rộng sang Android.
- [ ] Dùng bộ thành phần UI chung cho màn hình Cài đặt mới và định hướng hình
  ảnh của widget.

## Thứ tự chuẩn bị đề xuất

1. Rà soát UI và cài đặt hiện có; chốt ý nghĩa các tùy chọn lịch ôn.
2. Thiết kế màn hình Cài đặt và các thành phần UI dùng chung.
3. Song song nghiên cứu kỹ thuật widget iPhone, chốt phạm vi bản đầu.
4. Triển khai theo từng hạng mục và kiểm thử trên thiết bị thật trước phát hành.
