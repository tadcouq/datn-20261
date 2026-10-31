# StudySnap — trạng thái sẵn sàng MVP

Ngày rà soát gần nhất: **31/10/2026**.

## Kết luận

StudySnap **chưa sẵn sàng nghiệm thu là MVP iPhone-first hoàn chỉnh** theo vòng:

> Đăng nhập → Course/Week → PDF/PPTX → Capture/OCR → xác nhận slide → Card AI nháp → duyệt → ôn tập.

Hai lớp hiện cùng tồn tại:

1. **Baseline v1 photo-first:** camera, thư viện ảnh local, lịch ôn Photo, progress, reminder và Social/Group. Lớp này giữ nguyên, chạy song song.
2. **Lát cắt v2 đang triển khai:** auth bắt buộc, Course/Week, Deck ingest server, Slide, text matcher, Capture + Vision OCR + xác nhận slide.

Course/Week/Deck/Slide và Capture/OCR/xác nhận slide (Đợt 2) đã có code và test tự động; các lỗi đã biết K1–K13 đã xử lý ở Đợt 0, còn chờ UAT thiết bị. Card AI và ôn Card mới có bảng Prisma, chưa có API và UI.

## Quyết định phạm vi (31/10/2026)

| Chủ đề | Quyết định |
|---|---|
| OCR Capture | Chỉ Apple Vision on-device. Server chỉ nhận OCR text; không server OCR fallback, không upload ảnh Capture. |
| AI provider | Người dùng chọn Anthropic (Claude), OpenAI, OpenAI-compatible hoặc Google Gemini bằng key riêng; có provider hệ thống mặc định. Bắt buộc mã hoá key và SSRF guard. |
| Xác nhận slide | Không tự gắn; luôn chọn slide hoặc `NONE`; tối đa 4 ứng viên. |
| Hoãn post-MVP | iOS Share Extension, migration Photo v1 sang Card, OCR trang PDF scan, Highlight/StudyNote, Course Pack, Android, fallback chain provider. |
| Quality gate | Là mục tiêu để đo và báo cáo trên dataset nhỏ, không chặn phát triển. |

## Bằng chứng tự động hiện tại

- Client: 63 test và TypeScript typecheck.
- Server: 63 test và TypeScript typecheck.
- Expo autolinking nhận local module `vision-ocr` (`VisionOcrModule`); Swift chưa build vì chưa chạy `expo run:ios`.
- Expo web export và public config đã chạy.
- API local `/v1/health/live` và `/v1/health/ready` đã từng trả thành công; ready nay kiểm PostgreSQL, Redis và MinIO (chưa chạy lại trên stack local sau khi sửa).
- PostgreSQL, Redis và MinIO local healthy.
- PDF một trang đã từng ingest qua Docker worker thành Deck `READY` và tạo Slide/object.
- OpenAPI v0.2.0 mô tả Course/Deck/Slide/Job/Capture (đã có code) và Card/Review/AI provider (chưa có code).

Các bằng chứng trên không thay thế UAT iPhone hoặc kiểm thử integration contract đầy đủ.

## Lỗi đã biết (rà soát code 31/10/2026, đã xử lý ở Đợt 0)

Branch `v2-fix-known-bugs`. Mỗi lỗi có test tự động, trừ các mục chỉ kiểm chứng được trên thiết bị (ghi rõ bên dưới).

| Mã | Lỗi | Cách sửa | Bằng chứng | Trạng thái |
|---|---|---|---|---|
| K1 | API trả Deck `UPLOADED` nhưng CHECK SQLite là `UPLOADING` | `DECK_STATUSES` dùng chung (`client/src/domain/deck-status.ts`); migration v6 dựng lại `deck_cache` với CHECK sinh từ danh sách này | `client/src/db/user-scoped-data.test.ts` (SQLite thật qua `node:sqlite`) | FIXED |
| K2 | Logout/refresh thất bại không publish `false` cho auth gate | `clearSession()` (native và web) luôn gọi `publishAuthState(false)` | Typecheck; cần UAT thiết bị | FIXED, chờ UAT |
| K3 | Logout/xoá tài khoản không xoá cache v5 và queue | `client/src/auth/local-account-data.ts`: chờ queue rảnh, xoá mọi bảng theo tài khoản và file upload; lưu `sessionOwnerUserId`, đăng nhập user khác thì xoá trước | `user-scoped-data.test.ts` | FIXED, chờ UAT |
| K4 | File chọn từ picker chỉ lưu URI cache | `client/src/platform/deck-upload-storage.ts` copy vào `documentDirectory/deck-uploads/`, xoá khi upload xong | Typecheck; cần UAT kill app | FIXED, chờ UAT |
| K5 | `processDeckUploadQueue` chạy chồng | `client/src/queue/single-flight.ts` | `single-flight.test.ts` | FIXED |
| K6 | Slide của cả Week gán cho mọi Deck | API trả `deckId`; client lọc bằng `slidesOfDeck` | `server/src/slides/slides.service.test.ts`, `client/src/domain/deck-slides.test.ts` | FIXED |
| K7 | Tạo Course gọi `replaceCourseCache([course])` | `upsertCourseCache(course)` | Typecheck | FIXED |
| K8 | Week hiện tại tính theo UTC | `resolveCurrentWeekIndex` tính theo `Asia/Ho_Chi_Minh` | `server/src/courses/course-week.test.ts` | FIXED |
| K9 | Job treo `RUNNING`; lần thử giữa báo `FAILED` | Lần thử tạm thời về `QUEUED`; chỉ lần cuối `FAILED`; lỗi tất định dùng `UnrecoverableError`; worker reconcile job mồ côi lúc khởi động (`DECK_JOB_LOST`) và job stalled (`DECK_WORKER_STALLED`) | `server/src/jobs/deck-ingest.processor.test.ts` | FIXED |
| K10 | `soffice` dùng chung profile | `-env:UserInstallation=file://<tmpdir>/lo-profile` mỗi job | `deck-ingest.processor.test.ts` | FIXED |
| K11 | `/health/ready` chỉ kiểm DB; compose thiếu `depends_on: redis` | Ready kiểm PostgreSQL, Redis, MinIO (timeout 2s, 503 `DEPENDENCY_UNAVAILABLE`); thêm `depends_on` | `server/src/health/health.controller.test.ts` | FIXED |
| K12 | Xoá tài khoản không xoá object | `StorageService.deletePrefix('users/<id>/')` | `auth.service.test.ts`, `storage.service.test.ts` | FIXED |
| K13 | Thumbnail `<Image uri>` không kèm header auth | Không cần sửa code: `thumbnailUrl` là presigned URL ký với `S3_PUBLIC_ENDPOINT`. Điều kiện: endpoint này phải truy cập được từ thiết bị (production: `https://${MEDIA_DOMAIN}`; local: IP LAN, không dùng `localhost`) | Đọc code `SlidesService` | NO CHANGE, chờ UAT |

Lỗi nhỏ đã sửa: Multer 413 trả `DECK_TOO_LARGE` và đọc giới hạn từ `MAX_DECK_UPLOAD_BYTES`; `GET /jobs/{id}` không còn trả `idempotencyKey`; bỏ N+1 khi list Deck; glob test được quote ở cả client và server.

Còn mở (chưa sửa, cần quyết định):

- Deck `FAILED` không upload lại được cùng file trong cùng Week, do ràng buộc unique `weekId + fileHash`; cũng chưa có endpoint retry. Hướng đề xuất: `POST /decks/{id}/retry`, hoặc cho phép thay thế Deck `FAILED` khi trùng hash.
- `classifyDeckUploadError` coi 401 là `blocked` vĩnh viễn. Sau khi đăng nhập lại thì job vẫn bị chặn tới khi người dùng bấm thử lại.

## Trạng thái theo lát cắt

| Phạm vi | Trạng thái | Còn thiếu trước nghiệm thu |
|---|---|---|
| Auth bắt buộc | Màn đăng nhập có tạo tài khoản, hiển thị máy chủ đang dùng; Cài đặt trước đăng nhập (ngôn ngữ, giao diện, Dev mode đổi URL API) | UAT login/đăng ký/logout/đổi tài khoản trên thiết bị |
| Vận hành server | `scripts/setup-server.sh local\|production\|native`; image fail build nếu thiếu LibreOffice/Poppler; trang `/status` (dịch vụ, worker heartbeat + version tool, queue, migration) — xem `docs/deployment.md` | Chạy thử `production` trên VPS Linux thật với domain |
| Course/Week | Có client/server/cache | Integration test với API thật |
| PDF/PPTX Files picker | Có code | App-kill/restart/offline UAT; retry Deck `FAILED` |
| Deck ingest worker | PDF E2E đã có | PPTX, failure fixtures, đo 30 trang, chạy thử kill worker |
| Slide browser | Grid thumbnail cơ bản | UAT thumbnail trên thiết bị (K13); viewer |
| Capture gắn Week | Có API (`CapturesModule`, idempotency) và outbox SQLite v7 | UAT kill app/offline ≥5 lần |
| OCR Apple Vision | Có Expo module `client/modules/vision-ocr` (Swift, `VNRecognizeTextRequest`, vi/en) | Build dev client `expo run:ios`; đo trên ảnh rõ/mờ/loá |
| Xác nhận match/`NONE` | Có API confirm và màn `captures/[captureId]` (1 gợi ý + 3 lựa chọn + “Không thuộc slide”); match lại khi Deck READY | UAT; đo top-1/top-3 trên dataset ~20 ảnh |
| AI provider (BYOK) | Chưa có | 4 adapter, AES-GCM, SSRF guard, màn Settings |
| Card AI nháp | Chưa có | Processor `CARD_GENERATION`, sourceQuote, `SUSPECT` |
| Review Card | Chưa có | Scheduler cho Card `ACCEPTED`, sync CardReview |

## Gate tiếp theo

- UAT các lỗi K2/K3/K4/K13 trên thiết bị.
- Chạy luồng Course → Week → upload PDF/PPTX → READY → thumbnail trên API local thật.
- UAT Capture/Vision OCR/xác nhận trên dev build iPhone.
- Hoàn thiện AI provider/Card/ôn Card trước khi dùng nhãn “MVP hoàn chỉnh”.
- UAT ít nhất một iPhone cũ và một iPhone mới; kiểm tra dark mode, VoiceOver và màn hình nhỏ.
- Đo ingest 30 trang, matching top-1/top-3 và chất lượng Card theo rubric trong `trace.md`.

## Tài liệu nguồn

- [Đặc tả v2](studysnap-v2-solution-spec.md)
- [Kế hoạch triển khai iPhone-first](iphone-first-mvp-implementation-steps.md)
- [Migration guide](studysnap-v2-repo-migration-guide.md)
- [Ma trận truy vết](trace.md)
- [Tổng quan baseline v1](legacy-v1-notes.md)
