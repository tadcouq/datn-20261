# StudySnap — đánh giá mức sẵn sàng MVP

Ngày đánh giá: 16/10/2026.

Các yêu cầu bổ sung ghi nhận ngày 20/10/2026 nằm trong
[backlog sau MVP](post-mvp-backlog.md): cá nhân hóa cài đặt/lịch ôn, chuẩn bị
widget iPhone và trau chuốt UI. Đây là kế hoạch tiếp theo, chưa phải coverage
đã hoàn thành của bản MVP.

## Kết luận

StudySnap hiện là **MVP candidate cho Giai đoạn 1 (local-first) và Social**, đã
hoàn tất các hạng mục code và vận hành tối thiểu trước device UAT. Luồng chụp →
thư viện → ôn → tiến độ đã đủ để kiểm chứng G1–G3; vòng đời tài khoản/nhóm, kiểm
duyệt System Admin, rate limit, HTTPS và backup/restore đã có implementation.

Không tuyên bố pilot-ready cho tới khi camera, SQLite migration, local
notification, share sheet và xóa file được UAT trên ít nhất một máy Android và
một máy iOS thật.

## Coverage theo SRS

| SRS | Trạng thái | Ghi chú |
| --- | --- | --- |
| F-01 Chụp nhanh | Đạt ở code | Cần đo thời gian mở/lưu trên thiết bị thật |
| F-02 Môn và ghi chú | Đạt | Nhớ môn gần nhất; ghi chú vẫn tùy chọn |
| F-03 Thư viện | Gần đạt | Có ngày/môn/tìm/sửa/xóa; chưa có pinch-to-zoom |
| F-04 Lịch ôn | Đạt | 1/3/7/14 ngày, tối đa 10 thẻ/ngày |
| F-05 Nhắc ôn | Đạt ở code | Một lịch cục bộ kế tiếp; bắt buộc UAT background thực tế |
| F-06 Phiên ôn | Gần đạt | Confidence + 3 giây + rating; sửa ghi chú thực hiện qua Library |
| F-07 Progress | Đạt | Heatmap có nhãn accessibility, weekly metrics, soft streak |
| F-08 Tài khoản | Đạt ở code | Auth/logout/xóa account; access token cũ bị vô hiệu sau khi xóa |
| F-09 Quản lý nhóm | Đạt ở code | Tạo/mời/thu hồi/join/leave/remove member/giải tán nhóm |
| F-10 Upload | Đạt ở code | Nén, strip metadata, retry, idempotency, delete queue |
| F-11 Feed | Đạt ở code | Thumbnail lazy-load và signed full-media URL |
| F-12 An toàn nội dung | Đạt ở code | System Admin có queue, signed media access được audit, REMOVE/DISMISS |
| M9 Cài đặt/quyền riêng tư | Gần đạt | Giờ nhắc, cảnh báo, export metadata, xóa local; thiếu export ảnh gốc |

## Gate bắt buộc trước pilot 5–10 người

- UAT Android/iOS thật cho permission denial, kill/reopen app, timezone và bộ
  nhớ gần đầy.
- Xác nhận notification vẫn phát khi app bị đóng và chỉ phát khi có thẻ đến hạn.
- Điền domain/secret thật, deploy Caddy HTTPS và thực hiện restore drill trên môi
  trường tách biệt theo runbook (cấu hình và script đã có).
- Kết nối error monitoring không chứa PII và chốt retention policy; rate limit
  toàn cục đã được bật bằng `RATE_LIMIT_*`.
- Chạy test migration trên database/SQLite có dữ liệu từ phiên bản trước.
- Chuẩn bị consent nghiên cứu và cách đo KPI G1–G3 cho nhóm pilot.

## Quyết định phát hành

- `EXPO_PUBLIC_ENABLE_SOCIAL=false`: có thể chuyển sang **internal device UAT**
  ngay sau khi build development client.
- `EXPO_PUBLIC_ENABLE_SOCIAL=true`: có thể vào internal UAT. Pilot bên ngoài chỉ
  go khi device UAT đạt, HTTPS có chứng thư hợp lệ và restore drill có biên bản.
