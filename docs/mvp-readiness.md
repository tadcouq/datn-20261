# StudySnap — trạng thái sẵn sàng MVP

Ngày rà soát gần nhất: **31/10/2026**.

## Kết luận

StudySnap **chưa sẵn sàng nghiệm thu là MVP iPhone-first hoàn chỉnh** theo vòng:

> Đăng nhập → Course/Week → PDF/PPTX → Capture/OCR → xác nhận slide → Card AI nháp → duyệt → ôn tập.

Hai lớp hiện cùng tồn tại:

<<<<<<< Updated upstream
1. **Baseline v1 photo-first:** camera, thư viện ảnh local, lịch ôn Photo, progress, reminder và Social/Group. Lớp này giữ nguyên, chạy song song.
2. **Lát cắt v2 đang triển khai:** auth bắt buộc, Course/Week, Deck ingest server, Slide và text matcher.

Nửa đầu vòng (Course/Week/Deck/Slide) đã có code và test tự động nhưng còn lỗi đã biết (mục “Lỗi đã biết”). Nửa sau (Capture/OCR/xác nhận/Card AI/ôn Card) mới có bảng Prisma, chưa có API và UI.

## Quyết định phạm vi (31/10/2026)

| Chủ đề | Quyết định |
|---|---|
| OCR Capture | Chỉ Apple Vision on-device. Server chỉ nhận OCR text; không server OCR fallback, không upload ảnh Capture. |
| AI provider | Người dùng chọn Anthropic (Claude), OpenAI, OpenAI-compatible hoặc Google Gemini bằng key riêng; có provider hệ thống mặc định. Bắt buộc mã hoá key và SSRF guard. |
| Xác nhận slide | Không tự gắn; luôn chọn slide hoặc `NONE`; tối đa 4 ứng viên. |
| Hoãn post-MVP | iOS Share Extension, migration Photo v1 sang Card, OCR trang PDF scan, Highlight/StudyNote, Course Pack, Android, fallback chain provider. |
| Quality gate | Là mục tiêu để đo và báo cáo trên dataset nhỏ, không chặn phát triển. |

## Bằng chứng tự động hiện tại

- Client: 53 test và TypeScript typecheck.
- Server: 33 test và TypeScript typecheck.
- Expo web export và public config đã chạy.
- API local `/v1/health/live` và `/v1/health/ready` trả thành công (ready hiện chỉ kiểm tra PostgreSQL).
- PostgreSQL, Redis và MinIO local healthy.
- PDF một trang đã từng ingest qua Docker worker thành Deck `READY` và tạo Slide/object.
- OpenAPI v0.2.0 mô tả Course/Deck/Slide/Job (đã có code) và Capture/Card/Review/AI provider/health (chưa có code).

Các bằng chứng trên không thay thế UAT iPhone hoặc kiểm thử integration contract đầy đủ.

## Lỗi đã biết (rà soát code 31/10/2026)

| Mã | Lỗi | Vị trí | Hậu quả |
|---|---|---|---|
| K1 | API trả Deck `UPLOADED` nhưng CHECK SQLite là `UPLOADING` | `client/src/db/database.ts`, `client/src/api/decks.ts` | `replaceDeckCache` rollback, danh sách Deck không làm mới |
| K2 | Logout/refresh thất bại không publish `false` cho auth gate | `client/src/auth/auth-state.ts`, `client/app/login.tsx` | Người dùng đã đăng xuất vẫn ở trong tabs, API lỗi 401 |
| K3 | Logout/xoá tài khoản không xoá `course_cache`, `deck_cache`, `deck_upload_jobs` | `client/src/...delete-queue.ts` | Dữ liệu và file chờ upload lộ hoặc bị upload sang tài khoản kế tiếp |
| K4 | File chọn từ picker chỉ lưu URI cache | `client/src/queue/deck-upload-queue.ts` | iOS dọn cache thì upload hỏng vĩnh viễn |
| K5 | `processDeckUploadQueue` không có khoá, chạy chồng | `client/src/queue/deck-upload-queue.ts` | Gửi trùng, chỉ an toàn nhờ idempotency server |
| K6 | Slide của cả Week gán cho mọi Deck | `client/app/courses/[courseId].tsx` | Tuần có nhiều Deck hiển thị sai |
| K7 | Tạo Course gọi `replaceCourseCache([course])` | `client/app/(tabs)/courses.tsx` | Xoá các Course khác khỏi cache |
| K8 | Week hiện tại tính theo UTC | `server/src/courses/course-week.ts` | Người dùng UTC+7 thấy tuần trước từ 0h–7h ngày đầu tuần |
| K9 | Job treo `RUNNING` khi worker bị kill; lần thử giữa báo `FAILED` | `server/src/jobs/deck-ingest.processor.ts` | Deck treo `PROCESSING`; client thấy trạng thái nhảy |
| K10 | `soffice` dùng chung profile | `server/src/jobs/deck-ingest.processor.ts` | Lỗi lock khi tăng concurrency |
| K11 | `/health/ready` không kiểm Redis/MinIO; compose `server` thiếu `depends_on: redis` | `server/src/health`, `deploy/docker-compose.production.yml` | Báo healthy khi queue đã chết |
| K12 | Xoá tài khoản không xoá object Deck/Slide | `server/src/auth/auth.service.ts` | Trái FR-22, rác lưu trữ |
| K13 | Thumbnail `<Image uri>` cần xác minh signed URL hoạt động trên thiết bị | `client/app/courses/[courseId].tsx` | Có thể 401 |

Lỗi nhỏ: Multer 413 trả `HTTP_413` thay vì `DECK_TOO_LARGE`; giới hạn 50 MiB hard-code; `GET /jobs/{id}` trả `idempotencyKey`; N+1 khi list Deck; glob test `src/**/*.test.ts` không quote.

=======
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

>>>>>>> Stashed changes
## Trạng thái theo lát cắt

| Phạm vi | Trạng thái | Còn thiếu trước nghiệm thu |
|---|---|---|
<<<<<<< Updated upstream
| Auth bắt buộc | Có code | Sửa K2/K3; UAT login/logout/đổi tài khoản trên thiết bị |
| Course/Week | Có client/server/cache | Sửa K7/K8; integration test với API thật |
| PDF/PPTX Files picker | Có code | Sửa K1/K4/K5; app-kill/restart/offline UAT |
| Deck ingest worker | PDF E2E đã có | Sửa K9/K10/K11; PPTX, failure fixtures, đo 30 trang |
| Slide browser | Grid thumbnail cơ bản | Sửa K6/K13; viewer |
| Capture gắn Week | Chưa có API | `CapturesModule`, outbox client |
| OCR Apple Vision | Chưa có | Expo native module `VNRecognizeTextRequest` (cần dev build) |
| Xác nhận match/`NONE` | Matcher server có | API confirm và UI bắt buộc xác nhận |
| AI provider (BYOK) | Chưa có | 4 adapter, AES-GCM, SSRF guard, màn Settings |
| Card AI nháp | Chưa có | Processor `CARD_GENERATION`, sourceQuote, `SUSPECT` |
| Review Card | Chưa có | Scheduler cho Card `ACCEPTED`, sync CardReview |

## Gate tiếp theo

- Sửa K1–K13, mỗi lỗi có test.
- Chạy luồng Course → Week → upload PDF/PPTX → READY → thumbnail trên API local thật.
- Hoàn thiện Capture/Vision OCR/xác nhận/AI provider/Card/ôn Card trước khi dùng nhãn “MVP hoàn chỉnh”.
- UAT ít nhất một iPhone cũ và một iPhone mới; kiểm tra dark mode, VoiceOver và màn hình nhỏ.
- Đo ingest 30 trang, matching top-1/top-3 và chất lượng Card theo rubric trong `trace.md`.
=======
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
>>>>>>> Stashed changes

## Tài liệu nguồn

- [Đặc tả v2](studysnap-v2-solution-spec.md)
- [Kế hoạch triển khai iPhone-first](iphone-first-mvp-implementation-steps.md)
- [Migration guide](studysnap-v2-repo-migration-guide.md)
- [Ma trận truy vết](trace.md)
- [Tổng quan baseline v1](legacy-v1-notes.md)
