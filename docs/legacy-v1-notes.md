# StudySnap v1 — ghi chú lịch sử

> **Vai trò: lịch sử.** Chỉ mô tả baseline v1; tài liệu hiện hành liệt kê ngay dưới.

Tài liệu này lưu bối cảnh của hướng **photo-first/local-first v1** đến ngày 23/10/2026. Nó không phải roadmap, kiến trúc đích hay checklist phát hành hiện hành.

> Đợt 8 (12/11/2026) đã gỡ nhóm, mã mời, chia sẻ ảnh Photo v1 và báo cáo vi phạm (Đợt 8.2), và bỏ luồng chụp Photo v1 khỏi tab Chụp (Đợt 8.3). Các mục Group/Share/Social/Moderation bên dưới chỉ là bối cảnh cũ; xem [spec Đợt 8](superpowers/specs/2026-11-12-server-scoped-features-design.md).

Nguồn hiện hành:

- [Đặc tả StudySnap v2](studysnap-v2-solution-spec.md)
- [Kế hoạch iPhone-first MVP](iphone-first-mvp-implementation-steps.md)
- [Migration guide](studysnap-v2-repo-migration-guide.md)
- [Traceability](trace.md)
- [Readiness hiện tại](mvp-readiness.md)

## Baseline được giữ lại

- Camera, ảnh private, thư viện và Photo review 1/3/7/14 là code v1 có thể tái sử dụng.
- Reminder, progress, theme, i18n, Dev mode và widget iOS vẫn còn trong app. Group/Share đã gỡ (Đợt 8.2); `/admin` nay là console vận hành tutor/runtime/DB.
- Widget Small/Medium đã build trên Simulator nhưng chưa nghiệm thu máy thật; chi tiết tại [widget-iphone.md](widget-iphone.md).
- Course Pack, Android parity, widget mới và web production không thuộc phạm vi hiện tại.

## Những quyết định v1 đã bị thay thế

Các tuyên bố sau chỉ đúng với v1 và không được dùng để thiết kế v2:

- Không bắt buộc đăng nhập cho camera/thư viện/review.
- “Môn học” chỉ là chuỗi local gắn Photo.
- Ảnh Photo là đơn vị ôn tập chính.
- Server chỉ phục vụ Identity/Group/Share.
- AI và xử lý tài liệu không nằm trên critical path.

V2 thay thế bằng auth bắt buộc cho luồng học mới, Course/Week phía server, PDF/PPTX ingest, Capture/OCR, xác nhận Slide, Card AI nháp và review chỉ với Card đã chấp nhận.

## Bằng chứng lịch sử

Đến 23/10/2026, v1 đã có camera/library/review/progress local, notification, Social/Group, media private, moderation, deploy scripts và widget Simulator. Các con số test/build tại thời điểm đó đã lỗi thời; xem [mvp-readiness](mvp-readiness.md) để biết bằng chứng hiện tại.
