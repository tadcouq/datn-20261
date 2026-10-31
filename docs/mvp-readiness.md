# StudySnap — trạng thái sẵn sàng MVP

Ngày rà soát gần nhất: **31/10/2026**.

## Kết luận

StudySnap **chưa sẵn sàng nghiệm thu là MVP iPhone-first hoàn chỉnh** theo vòng:

> Đăng nhập → Course/Week → PDF/PPTX → Capture/OCR → xác nhận slide → Card AI nháp → duyệt → ôn tập.

Hai lớp hiện cùng tồn tại:

1. **Baseline v1 photo-first:** camera, thư viện ảnh local, lịch ôn Photo, progress, reminder và Social/Group.
2. **Lát cắt v2 đang triển khai:** auth bắt buộc, Course/Week, Deck ingest server, Slide và text matcher.

Course/Week/Deck đã có implementation client/server và test tự động, nhưng vẫn phải qua integration/device UAT trước khi gọi là testable end-to-end. Capture/OCR/confirmation/Card AI/Card review của v2 chưa được triển khai đầy đủ.

## Bằng chứng tự động hiện tại

- Client: 53 test và TypeScript typecheck.
- Server: 33 test và TypeScript typecheck.
- Expo web export và public config đã chạy.
- API local `/v1/health/live` và `/v1/health/ready` trả thành công.
- PostgreSQL, Redis và MinIO local healthy.
- PDF một trang đã từng ingest qua Docker worker thành Deck `READY` và tạo Slide/object.
- OpenAPI có Course/Deck/Slide/Job; Capture/Card/Review còn thiếu.

Các bằng chứng trên không thay thế UAT iPhone hoặc kiểm thử integration contract đầy đủ.

## Trạng thái theo lát cắt

| Phạm vi | Trạng thái | Còn thiếu trước nghiệm thu |
|---|---|---|
| Auth bắt buộc | Có code | UAT login/logout/token invalidation trên thiết bị |
| Course/Week | Có client/server/cache | Integration test với API thật và migration SQLite có dữ liệu |
| PDF/PPTX Files picker | Có code | Durable file copy, app-kill/restart/offline UAT |
| Deck ingest worker | PDF E2E đã có | PPTX, scan, timeout/failure fixtures, benchmark 30 trang |
| Slide browser | Grid thumbnail cơ bản | Viewer/cache và signed URL UAT |
| Capture gắn Week | Chưa đủ | API/outbox và privacy derivative |
| OCR hybrid | Chưa có | Apple Vision module và server fallback |
| Xác nhận match/`NONE` | Chưa có | Capture integration và UI bắt buộc xác nhận |
| Card AI nháp | Chưa có | Provider adapter, sourceQuote, SUSPECT, moderation |
| Review Card | Chưa có | Accepted-card scheduler, sync và Photo compatibility migration |
| Share Extension | Chưa có | App Group inbox và recovery |

## Gate tiếp theo

- Chạy luồng Course → Week → upload PDF/PPTX → READY → thumbnail trên API local thật.
- Test queue sau app kill, offline/relaunch và file URI không bị mất.
- Test SQLite upgrade từ database v1 có Photo/Review thật.
- Hoàn thiện Capture/OCR/confirmation/Card trước khi dùng nhãn “MVP hoàn chỉnh”.
- UAT ít nhất một iPhone cũ và một iPhone mới; kiểm tra dark mode, VoiceOver và màn hình nhỏ.
- Benchmark ingest 30 trang, corpus matching và quality gate Card theo `trace.md`.

## Tài liệu nguồn

- [Đặc tả v2](studysnap-v2-solution-spec.md)
- [Kế hoạch triển khai iPhone-first](iphone-first-mvp-implementation-steps.md)
- [Migration guide](studysnap-v2-repo-migration-guide.md)
- [Ma trận truy vết](trace.md)
- [Tổng quan baseline v1](legacy-v1-notes.md)
