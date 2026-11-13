# StudySnap v2 — hướng dẫn chuyển đổi repository (bản lịch sử)

> **Vai trò:** gap analysis và kế hoạch chuyển repo từ v1 sang v2, viết 30/10/2026. Phần lớn đã thực hiện. Trạng thái hiện hành: [trace](trace.md) (theo FR), [mvp-readiness](mvp-readiness.md) (nghiệm thu), [đặc tả v2](studysnap-v2-solution-spec.md) (kiến trúc đích). Tài liệu này chỉ còn giữ baseline, nguyên tắc tái sử dụng và các khoảng trống Post-MVP.

## 1. Baseline hiện tại (13/11/2026)

| Khu vực | Hiện trạng |
|---|---|
| Client | Expo 57 / React Native 0.86 / Expo Router, iPhone-first; SQLite và ảnh app-private; Course/Week/Deck, Capture + Apple Vision OCR, Card và ôn tập, gia sư AI, môn học được chia sẻ (`app/shared`), widget iOS. Luồng chụp Photo v1 đã bỏ khỏi tab Chụp (Đợt 8.3), ảnh cũ xem ở `app/library.tsx` |
| Server | NestJS + Prisma/PostgreSQL. Module trong `server/src`: admin, ai, ai-provider, auth, captures, cards, courses, decks, health, jobs, shared, slides, status, storage, tutor; worker riêng (`worker.ts`) |
| Storage/queue | MinIO cho Deck/Slide; BullMQ deck-ingest trên Redis (object ảnh chia sẻ cũ dưới `groups/` dọn bằng script `cleanup:group-shares`, xem [deployment](deployment.md)) |
| Deploy | Docker Compose production, Caddy HTTPS, backup/restore; xem [deployment](deployment.md) và [developer-local-setup](developer-local-setup.md) |
| Contract | `contracts/openapi.yaml` v0.3.0 |

Đã gỡ: Group, Invite, Share ảnh và Report (Đợt 8.2), thay bằng chia sẻ môn học trong server chỉ đọc. V2 không đổi tên entity v1: `Photo` khác `Capture/Card`, và chia sẻ môn học khác snapshot `CoursePack`.

## 2. Phần v1 được tái sử dụng

- Auth, refresh rotation, RBAC theo ownership, trace ID, response envelope, rate limit và Health.
- MinIO private object, signed URL và Caddy HTTPS.
- SQLite migration framework, file ảnh app-private và durable queue pattern.
- Review domain 1/3/7/14, confidence, tối thiểu 3 giây, local notifications và progress accessibility.
- Backup/restore scripts (cần mở rộng sang object Deck/Slide và có restore drill).

## 3. Khoảng trống còn lại so với đặc tả

Chi tiết trạng thái từng FR ở [trace](trace.md). Các hạng mục sau vẫn **chưa làm** (Post-MVP hoặc chờ đo):

- Migration Photo v1 sang Card `PHOTO` (hoãn theo quyết định 31/10/2026; Photo v1 chạy song song). Nếu làm: Course "Chưa phân loại", `photos` → `Capture` + Card `PHOTO`, `review_logs` → `card_reviews` giữ timestamp/confidence/grade/step, không xoá bảng/file cũ cho tới khi kiểm chứng và có rollback; test dữ liệu trống/lớn/bị ngắt/chạy lại.
- `Highlight`, `StudyNote`, `AiUsage`, `CoursePack` (chưa có trong `server/prisma/schema.prisma`); Course Pack phải thiết kế lại vì nhóm đã gỡ.
- Sync theo cursor (`sync_cursor`), fallback chain giữa provider, ma trận capabilities, OCR server cho trang PDF scan, Share Extension, Android/web, embedding.
- Spike và dataset đo top-1/top-3, tỉ lệ Card được chấp nhận ([trace](trace.md) §6); load/NFR, restore drill, device UAT.

Nguyên tắc còn áp dụng khi mở rộng:

- Mọi endpoint con xác minh ownership từ tài nguyên gốc, không tin `ownerId` trong request.
- Không chạy LibreOffice, Poppler hay OCR trong request lifecycle của API.
- Không lưu `localPhotoRef` lên API; ảnh Capture không rời thiết bị, MVP chỉ gửi OCR text.
- Không log key, OCR text, ảnh hoặc raw provider response ở production; cascade cleanup PostgreSQL + MinIO + encrypted key.
- Nâng version `contracts/openapi.yaml` và cập nhật schema trước implementation mỗi phase; giữ envelope, trace ID và error code hiện có.
- 9Router/Ollama nội bộ chỉ qua allowlist của quản trị; `localhost` trên điện thoại không trỏ tới server StudySnap.

## 4. Cấu hình bảo mật/AI liên quan

Nguồn: `server/src/config/env.ts`, mẫu `server/.env.example`.

- `AI_KEY_ENCRYPTION_KEY` (AES-256-GCM, key write-only);
- provider hệ thống mặc định: `AI_SYSTEM_PROVIDER`, `AI_SYSTEM_MODEL`, `AI_SYSTEM_API_KEY`, `AI_SYSTEM_BASE_URL`;
- `AI_ALLOW_PRIVATE_BASE_URL`, `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_RESPONSE_BYTES`;
- giới hạn Deck và job: `MAX_DECK_UPLOAD_BYTES`, `MAX_DECK_PAGES`, `MATCH_MIN_OCR_CHARACTERS`, `JOB_MAX_ATTEMPTS`, `JOB_BACKOFF_MS`, `DECK_WORKER_CONCURRENCY`;
- runtime gia sư: `CLAUDE_AGENT_ENABLED`, `CODEX_AGENT_ENABLED` và các biến `CLAUDE_*`/`CODEX_*`; allowlist admin: `ADMIN_EMAILS`.

## 5. Vai trò các tài liệu

| File | Vai trò |
|---|---|
| `README.md` | Landing page |
| `docs/studysnap-v2-solution-spec.md` | Đặc tả kiến trúc đích và quyết định sản phẩm |
| `docs/trace.md` | Trace FR và trạng thái triển khai |
| `docs/mvp-readiness.md` | Nghiệm thu MVP, lỗi đã biết, bằng chứng |
| `docs/deployment.md`, `docs/developer-local-setup.md` | Vận hành và chạy local |
| `docs/widget-iphone.md` | Widget iOS |
| `docs/iphone-first-mvp-implementation-steps.md` | Lịch sử: checklist triển khai MVP |
| `docs/studysnap-v2-repo-migration-guide.md` | Lịch sử: tài liệu này |
| `docs/legacy-v1-notes.md` | Lịch sử: baseline v1 |
| `docs/superpowers/**` | Spec/plan từng đợt, giữ làm lịch sử |

## 6. Definition of done cho một yêu cầu

Một FR chỉ ghi "đạt" khi có: nguồn đặc tả, OpenAPI/schema, implementation client/server, automated test, kết quả chạy và môi trường, kiểm tra NFR/security/privacy liên quan, và [trace](trace.md) đã cập nhật. Có code không đồng nghĩa đã nghiệm thu; tài liệu target không đồng nghĩa chức năng đã tồn tại.
