# StudySnap v2 — hướng dẫn chuyển đổi repository

Tài liệu này đối chiếu [đặc tả v2](studysnap-v2-solution-spec.md) với code hiện tại. Đây là kế hoạch thay đổi; các mục chưa đánh dấu hoàn tất không được hiểu là đã có implementation.

## 1. Baseline hiện tại

| Khu vực | Hiện trạng |
|---|---|
| Client | Expo/React Native/Expo Router; SQLite và ảnh app-private; luồng photo-first; review, progress, notifications, Social và widget iOS |
| Server | NestJS + Prisma/PostgreSQL; Auth, Group, Share, Report, Admin và Health |
<<<<<<< Updated upstream
| Storage | MinIO cho ảnh chia sẻ và Deck/Slide; BullMQ deck-ingest worker đã chạy trên Redis |
| Deploy | Docker Compose production, Caddy HTTPS, backup/restore |
| Contract | OpenAPI v0.2.0: auth/group/share v1, Course/Deck/Slide/Job (có code), Capture/Card/Review/AI provider (chưa có code) |
=======
| Storage | MinIO cho ảnh chia sẻ; Redis đã có ở hạ tầng nhưng chưa có BullMQ worker |
| Deploy | Docker Compose production, Caddy HTTPS, backup/restore |
| Contract | OpenAPI v0.1 chủ yếu auth/group/photo share |
>>>>>>> Stashed changes

V2 là target architecture. Không đổi tên vội các entity v1 rồi coi như hoàn tất: `Photo` khác `Capture/Card`, và `Share` khác snapshot `CoursePack`.

## 2. Những phần được tái sử dụng

- Auth, refresh rotation, Group/Invite/RBAC, trace ID, response envelope, rate limit và Health.
- MinIO private object, signed URL và Caddy HTTPS.
- SQLite migration framework, file ảnh app-private và durable queue pattern.
- Review domain 1/3/7/14, confidence, tối thiểu 3 giây, local notifications và progress accessibility.
- Backup/restore scripts, sau khi mở rộng sang object Deck/Slide và kiểm thử restore.

## 3. Client

### 3.1 Database và migration

Điểm bắt đầu: `client/src/db/database.ts` và các repository hiện có.

Cần thêm:

- `courses`, `weeks`, `decks`, `slides`;
- `captures` và bảng client-only `capture_local`;
- `highlights`, `cards`, `card_reviews`, `study_notes`;
- `processing_jobs_cache`, `sync_cursor`, `sync_outbox`;
- idempotency/device event ID cho upload và review sync.

<<<<<<< Updated upstream
Migration v1 (**hoãn post-MVP** theo quyết định 31/10/2026; Photo v1 chạy song song):
=======
Migration v1:
>>>>>>> Stashed changes

1. Tạo Course “Chưa phân loại” và một Week migration.
2. Với mỗi `photos`, tạo `Capture` local và Card `PHOTO`.
3. Chuyển `review_logs` thành `card_reviews`, giữ timestamp/confidence/grade/step.
4. Không xoá bảng/file cũ cho tới khi migration được kiểm chứng và rollback strategy được ghi nhận.
5. Test dữ liệu trống, dữ liệu lớn, migration bị ngắt và chạy lại.

### 3.2 Điều hướng và màn hình

Điểm bắt đầu: `client/app/(tabs)/_layout.tsx` và các route hiện tại.

Cần bổ sung hoặc thay đổi:

- Course/Week list, detail và selector;
- upload PDF/PPTX, Deck status và Slide grid/viewer;
<<<<<<< Updated upstream
- Camera gắn Course/Week và Apple Vision OCR (marks hoãn);
- tối đa 4 ứng viên, chọn tay hoặc `NONE`, không tự gắn;
- Card draft review, edit/reject/accept (Highlight hoãn);
- StudyNote theo Week (hoãn);
- AI provider settings: chọn một trong Anthropic/OpenAI/OpenAI-compatible/Gemini, key, model, base URL, nút kiểm tra (capability/quota dashboard hoãn);
- processing job status/cancel/retry;
- Card-based review queue tối đa 10 và nguồn slide/highlight;
- heatmap “còn việc/hoàn tất”;
- Course Pack publish/preview/import thay photo feed/share (hoãn post-MVP).

Giữ ảnh gốc và ảnh Capture trên thiết bị. MVP chỉ gửi OCR text từ Apple Vision; không upload ảnh dẫn xuất.
=======
- Camera gắn Course/Week, marks và note;
- top-3 match/manual/`NONE`;
- Highlight/Card draft review, edit/reject/accept;
- StudyNote theo Week;
- AI provider settings, probe, capability, quota và usage;
- processing job status/cancel/retry;
- Card-based review queue tối đa 10 và nguồn slide/highlight;
- heatmap “còn việc/hoàn tất”;
- Course Pack publish/preview/import thay photo feed/share.

Giữ ảnh gốc trên thiết bị. Chỉ upload bản dẫn xuất nén sau consent và quản lý retention rõ ràng.
>>>>>>> Stashed changes

### 3.3 Sync/offline

- Pull server content theo cursor `updatedAt` hoặc cursor opaque.
- Outbox cho Capture upload, Card state/edit và CardReview append-only.
- Retry idempotent và phân biệt lỗi auth, quota, validation, network.
- Không lưu `localPhotoRef` lên API.
- Scheduler đọc Card `ACCEPTED` từ SQLite để phiên ôn mở dưới 1 giây offline.

## 4. Server

### 4.1 Prisma schema

Điểm bắt đầu: `server/prisma/schema.prisma`.

Thêm theo thứ tự phụ thuộc:

1. `Course`, `Week`.
2. `Deck`, `Slide`.
3. `Capture`, `Highlight`.
4. `Card`, `CardReview`, `StudyNote`.
<<<<<<< Updated upstream
5. `AiProviderConfig` (một bản ghi/người), `ProcessingJob`; `AiUsage` hoãn.
6. `CoursePack`, `CoursePackGroup` (hoãn).
=======
5. `AiProvider`, `ProcessingJob`, `AiUsage`.
6. `CoursePack`, `CoursePackGroup`.
>>>>>>> Stashed changes
7. Sync/idempotency fields và indexes.

Yêu cầu index tối thiểu: ownership, `updatedAt`, Week/Card state/due date, job status, provider priority, pack/group, unique device event/idempotency keys.

Không bỏ `Share` ngay. Giữ compatibility trong migration window, chuyển Report sang target tổng quát hoặc thêm `coursePackId`, rồi mới deprecate photo-share API.

### 4.2 NestJS modules

Điểm bắt đầu: `server/src/app.module.ts`.

Thêm module:

- `courses` / `weeks`;
- `decks` / `slides`;
- `captures` / `matching`;
- `cards` / `reviews`;
- `processing-jobs`;
<<<<<<< Updated upstream
- `ai-provider` (`ai-usage` hoãn);
- `course-packs` (hoãn);
=======
- `ai-providers` / `ai-usage`;
- `course-packs`;
>>>>>>> Stashed changes
- `sync` nếu dùng cursor API;
- shared object storage, crypto, SSRF-safe HTTP và ownership guards.

Mọi endpoint con phải xác minh ownership từ tài nguyên gốc, không tin `ownerId` trong request.

### 4.3 Queue và workers

<<<<<<< Updated upstream
BullMQ và process `deck-worker` đã có. Cần thêm:

- processor `CARD_GENERATION` (có thể chạy chung process worker);
- reconcile job `RUNNING` bị treo khi worker khởi động;
- không cần OCR worker trong MVP vì OCR chạy trên iPhone.
=======
Redis hiện mới là service hạ tầng. Thêm BullMQ và process độc lập:

- API producer;
- Deck ingest worker;
- OCR/match worker;
- AI worker.
>>>>>>> Stashed changes

Mỗi process có health/metrics, graceful shutdown, concurrency cấu hình và retry/backoff. Không chạy LibreOffice, Poppler hoặc OCR trong request lifecycle của API.

### 4.4 Ingest/OCR/matching

- Kiểm tra MIME/magic bytes, 50 MB/200 trang và file có password.
- LibreOffice headless đổi PPTX; Poppler tách trang/text/image.
<<<<<<< Updated upstream
- OCR trang scan: hoãn post-MVP. Capture OCR chạy on-device (Apple Vision).
- Chuẩn hoá tiếng Việt, TF-IDF/token cosine và fuzzy coverage.
- Trả tối đa 4 ứng viên với score; thresholds tập trung trong config.
- Object page/thumbnail là private; không có object Capture tạm trong MVP.

### 4.5 AI gateway

- `LlmPort` với bốn adapter: Anthropic, OpenAI, OpenAI-compatible, Google Gemini.
- Kiểm tra kết nối + structured JSON (probe vision/capability hoãn).
- Prompt/schema versioning và Zod validation.
- Quote verification, dedupe và `SUSPECT` flag.
- 401/403 dừng và yêu cầu sửa key; fallback chain hoãn.
- Token usage, nullable cost estimate và pricing version.
- Per-user concurrency; hết quota là job `FAILED` với `AI_QUOTA_EXCEEDED`.
=======
- OCR trang scan và Capture derivative bằng engine được chọn sau spike.
- Chuẩn hoá tiếng Việt, TF-IDF/token cosine và fuzzy coverage.
- Trả top-3 với score; thresholds tập trung trong config.
- Object tạm có retention/cleanup job; object page/thumbnail là private.

### 4.5 AI gateway

- `LlmPort` với OpenAI-compatible và Anthropic native adapter.
- Probe text/vision/structured JSON.
- Prompt/schema versioning và Zod validation.
- Quote verification, dedupe và `SUSPECT` flag.
- Fallback đúng nhóm lỗi; 401/403 dừng và yêu cầu sửa key.
- Token usage, nullable cost estimate và pricing version.
- Daily/monthly quota, per-user concurrency và `BLOCKED_QUOTA`.
>>>>>>> Stashed changes

### 4.6 Security/privacy

Điểm bắt đầu: `server/src/config/env.ts` và `.env.example`.

Bổ sung cấu hình:

- `AI_MASTER_KEY`;
<<<<<<< Updated upstream
- `AI_ALLOW_CUSTOM_ENDPOINTS` (cho `OPENAI_COMPATIBLE`);
- provider hệ thống mặc định (`AI_DEFAULT_PROVIDER`, `AI_DEFAULT_MODEL`, `AI_DEFAULT_API_KEY`);
=======
- `AI_ALLOW_CUSTOM_ENDPOINTS`;
>>>>>>> Stashed changes
- admin internal endpoint allowlist;
- request timeout/max response/max image bytes;
- queue concurrency/retry/backoff;
- deck limits;
- OCR/matching thresholds;
- prompt/schema versions;
<<<<<<< Updated upstream
- quota defaults.
=======
- quota defaults và temporary-object retention.
>>>>>>> Stashed changes

Bắt buộc:

- AES-256-GCM, random IV, auth tag; key write-only;
- SSRF defense gồm DNS/IP validation, rebinding defense và redirect policy;
- không log key, OCR text, ảnh hoặc raw provider response ở production;
- cascade cleanup PostgreSQL + MinIO + encrypted key;
<<<<<<< Updated upstream
- idempotency cho Capture, generation và Review sync.
=======
- idempotency cho Capture, generation, pack publish/import và Review sync.
>>>>>>> Stashed changes

## 5. Hạ tầng self-host

Điểm bắt đầu: `docker-compose.yml`, `deploy/docker-compose.production.yml`, Caddy và backup scripts.

Cần:

- image/command riêng cho API và từng worker, có thể dùng chung build artifact;
<<<<<<< Updated upstream
- package hệ điều hành LibreOffice và Poppler trong worker (đã có);
- Redis persistence/limits phù hợp queue;
- MinIO prefix theo người dùng cho deck source, slide page, thumbnail; xoá theo prefix khi xoá tài khoản;
=======
- package hệ điều hành LibreOffice, Poppler và OCR trong worker phù hợp;
- Redis persistence/limits phù hợp queue;
- MinIO bucket/prefix policy cho deck source, slide page, thumbnail và temporary capture derivative;
>>>>>>> Stashed changes
- health/readiness cho PostgreSQL, Redis, MinIO và worker heartbeat;
- resource limits để OCR/LibreOffice không làm nghẽn API;
- backup PostgreSQL + MinIO và restore drill có bằng chứng;
- cleanup/retention và log rotation.

9Router/Ollama nội bộ chỉ được cấu hình bởi quản trị qua allowlist. `localhost` trên điện thoại không trỏ tới server StudySnap.

## 6. OpenAPI và compatibility

Điểm bắt đầu: `contracts/openapi.yaml`.

- Nâng version và thêm schemas/endpoints v2 trước implementation mỗi phase.
- Giữ envelope/trace ID/error code hiện có.
- Định nghĩa upload multipart, job polling, pagination/cursor, idempotency header và error taxonomy.
- Đánh dấu photo Share endpoints deprecated, không âm thầm đổi response shape.
- Sinh/kiểm tra client types từ contract nếu pipeline hiện tại cho phép.

## 7. Tài liệu cần duy trì

| File | Vai trò sau chuẩn hóa |
|---|---|
| `README.md` | Landing page phân biệt v1 current và v2 target |
| `docs/legacy-v1-notes.md` | Baseline v1 lịch sử, không phải hướng dẫn active |
| `docs/studysnap-v2-solution-spec.md` | Đặc tả kiến trúc đích v2 |
| `docs/studysnap-v2-repo-migration-guide.md` | Gap analysis và kế hoạch sửa repo |
| `docs/trace.md` | Trace FR-01…FR-22 và trạng thái triển khai/kiểm thử |
<<<<<<< Updated upstream
| `docs/mvp-readiness.md` | Trạng thái nghiệm thu MVP v2, quyết định phạm vi và lỗi đã biết |
| `docs/iphone-first-mvp-implementation-steps.md` | Checklist triển khai MVP iPhone-first |
=======
| `docs/mvp-readiness.md` | Readiness v1 lịch sử; không dùng để tuyên bố v2 ready |
| `docs/mvp-readiness.md` và `docs/trace.md` | Readiness/roadmap active của v2 |
>>>>>>> Stashed changes
| `docs/widget-iphone.md` | Tài liệu widget v1; widget v2 là hậu kỳ |

## 8. Kế hoạch thực hiện ưu tiên

### P0 — Quyết định và contract

<<<<<<< Updated upstream
- [ ] Chốt Q1–Q3 (Q4, S1–S4 đã chốt 31/10/2026).
- [x] Chuẩn hoá privacy boundary, source of truth, hash và job taxonomy trong docs.
- [x] Cập nhật OpenAPI v0.2.0 cho lát dọc MVP.
=======
- [ ] Chốt Q1–Q4/P-01–P-08.
- [x] Chuẩn hoá privacy boundary, source of truth, hash và job taxonomy trong docs.
- [ ] Cập nhật OpenAPI phase S/1.
>>>>>>> Stashed changes
- [ ] Viết test plan và dataset governance.

### P1 — Spike

- [ ] Bộ dữ liệu ảnh/slide tiếng Việt có ground truth.
- [ ] Benchmark PDF text extraction/OCR và Capture OCR.
- [ ] Benchmark top-1/top-3 matching.
<<<<<<< Updated upstream
- [ ] Benchmark structured Card và quote verification.
- [ ] Ghi kết quả đo (mục tiêu, không chặn phát triển).

### P2 — Server foundation

- [x] Prisma/domain migrations.
- [ ] MinIO layout và cleanup.
- [x] BullMQ và deck-ingest worker.
- [x] Course/Week/Deck/Slide API.
- [ ] Capture API.
=======
- [ ] Benchmark structured Highlight/Card và quote verification.
- [ ] Ghi kết quả gate; chưa sửa UI chính trước kết luận.

### P2 — Server foundation

- [ ] Prisma/domain migrations.
- [ ] MinIO layout và cleanup.
- [ ] BullMQ và workers.
- [ ] Course/Week/Deck/Slide/Capture API.
>>>>>>> Stashed changes
- [ ] Ownership/idempotency/integration tests.

### P3 — Client Course/Capture

<<<<<<< Updated upstream
- [x] SQLite v2 (cache Course/Week/Deck, upload queue).
- PHOTO migration: hoãn post-MVP.
- [x] Course/Week/Deck/Slide UI (còn lỗi K1–K7, xem mvp-readiness).
- [ ] Context capture/Vision OCR/manual match (marks hoãn).
=======
- [ ] SQLite v2 và PHOTO migration.
- [ ] Course/Week/Deck/Slide UI.
- [ ] Context capture/marks/manual match.
>>>>>>> Stashed changes
- [ ] Sync/outbox/offline tests.

### P4 — AI và review

<<<<<<< Updated upstream
- [ ] Provider BYOK (4 loại), encryption, kiểm tra kết nối, SSRF.
- [ ] Card pipeline (StudyNote hoãn).
- [ ] Draft review UI.
- [ ] Card scheduler, queue 10 và heatmap v2.

### P5 — Social migration (post-MVP)
=======
- [ ] Provider encryption/probe/SSRF.
- [ ] Analyze/Card/StudyNote pipeline.
- [ ] Draft review UI.
- [ ] Card scheduler, queue 10 và heatmap v2.

### P5 — Social migration
>>>>>>> Stashed changes

- [ ] Course Pack snapshot/version.
- [ ] Publish/preview/import/fork.
- [ ] Fingerprint mapping, report và remove.
- [ ] Deprecate photo Share sau compatibility period.

### P6 — Pilot/operations

- [ ] Load/NFR/security/accessibility/device UAT.
- [ ] Restart/idempotency/restore drills.
- [ ] Consent, deletion và copyright checks.
- [ ] KPI instrumentation và quality gate report.

## 9. Definition of done cho một yêu cầu

Một FR chỉ được ghi “đạt” khi có đủ:

1. nguồn đặc tả/version;
2. OpenAPI/schema tương ứng;
3. client/server implementation;
4. automated test phù hợp;
5. test result và môi trường;
6. NFR/security/privacy checks liên quan;
7. traceability cập nhật.

Có code không đồng nghĩa đã nghiệm thu; tài liệu target không đồng nghĩa chức năng đã tồn tại.
