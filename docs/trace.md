# Ma trận truy vết yêu cầu — StudySnap v2

- **Phiên bản:** 1.3 (đồng bộ code đến Đợt 10)
- **Rà soát:** 13/11/2026. Test hiện tại: server 328, client 126. Bằng chứng nghiệm thu và lỗi đã biết: [mvp-readiness](mvp-readiness.md).
- **Nguồn:** [đặc tả v2](studysnap-v2-solution-spec.md); Đợt 8: FR-18 và FR-20 (chia sẻ ảnh, báo cáo vi phạm) đổi sang `REPLACED`, xem [spec Đợt 8](superpowers/specs/2026-11-12-server-scoped-features-design.md)
- **Lịch sử:** [các bước iPhone-first MVP](iphone-first-mvp-implementation-steps.md), [migration guide](studysnap-v2-repo-migration-guide.md), [ghi chú v1](legacy-v1-notes.md)

## 1. Quy ước trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| `REUSE` | Có thành phần v1 tái sử dụng được nhưng vẫn cần tích hợp/kiểm thử theo v2 |
| `PARTIAL` | Có một phần hành vi gần yêu cầu; mô hình hoặc luồng v2 chưa đủ |
| `MISSING` | Chưa có implementation v2 |
| `BLOCKED` | Chờ quyết định hoặc kết quả spike |
| `DEFERRED` | Ngoài phase v2 hiện tại |
| `REPLACED` | Đã thay bằng cơ chế khác trong Đợt 8 (không còn là hướng triển khai cũ) |

Các trạng thái trên là trạng thái triển khai, không phải kết luận nghiệm thu.

## 2. Truy vết chức năng

| FR | Phạm vi | Client hiện tại | Server hiện tại | Việc cần làm chính | Phase | Trạng thái |
|---|---|---|---|---|---|---|
| FR-01 | Course/Week | Auth bắt buộc, SQLite cache, Course list/create/detail và Week selector đã có; logout về màn login và xoá cache theo người dùng (K2, K3 đã sửa); tạo Course upsert cache (K7 đã sửa) | Prisma, CRUD và sinh Week/current-week đã chạy live; current week theo `Asia/Ho_Chi_Minh` (K8 đã sửa) | UAT iPhone đổi tài khoản, ownership integration test | 2 | PARTIAL |
| FR-02 | Deck ingest | Files picker PDF/PPTX, hàng đợi SQLite và retry/status đã có; file được copy vào `documentDirectory` (K4), queue single-flight (K5), enum dùng chung + migration v6 (K1); 401 chỉ tạm dừng job, đăng nhập lại chạy tiếp (K14); nút Thử lại cho Deck `FAILED` (K15) | Upload/idempotency/MinIO/BullMQ/LibreOffice/Poppler/Sharp đã chạy E2E với PDF; chỉ `FAILED` ở lần thử cuối, reconcile job mồ côi/stalled (K9), profile LibreOffice riêng (K10); `POST /decks/{id}/retry` (K15) | PPTX/failure fixtures, restart/device UAT; OCR trang scan hoãn | 3/4 | PARTIAL |
| FR-03 | Slide browser | Grid thumbnail theo Deck (lọc theo `deckId`, K6 đã sửa); chưa viewer toàn màn hình/cache offline | Có Slide, list theo Week và signed private image | Viewer/cache, ownership integration test và device UAT | 4 | PARTIAL |
| FR-04 | Context Capture | Màn `captures/new` gắn Course/Week (Đợt 8.3: chỉ môn `FULL`/`PHOTO_NOTES`), ảnh lưu `documentDirectory/slide-captures/`, outbox `capture_jobs` (migration v7) có idempotency/retry; module `vision-ocr`; ảnh không rời thiết bị | `CapturesModule`: tạo (Idempotency-Key UUID, replay 24h), list theo Week, get | UAT dev build iPhone (Vision thật, kill/offline) | 5 | IMPLEMENTED, chờ UAT |
| FR-05 | Marks/note | Có note v1; chưa có vùng `[0,1]` | Chưa có marks API/schema đầy đủ | Hoãn region editor; note tối thiểu đi cùng Capture/Card | Sau MVP | DEFERRED |
| FR-06 | Slide match | Màn xác nhận: 1 gợi ý + tối đa 3 lựa chọn + “Không thuộc slide”, bắt buộc chọn; xác nhận offline qua outbox SQLite v8, gợi ý được cache (K16) | `rankSlides`/`matchConfidence`; Capture `SUGGESTED`/`PENDING`, không tự gắn; confirm idempotent, chặn slide khác tuần (`CAPTURE_SLIDE_NOT_IN_WEEK`) và khi có Card ACCEPTED; match lại capture `PENDING` khi Deck READY | Đo top-1/top-3 trên dataset thật | 5/6 | IMPLEMENTED, chờ đo |
| FR-07 | Highlight | Không có | Không có | Ngoài lát dọc iPhone-first hiện tại | Sau MVP | DEFERRED |
| FR-08 | Card/StudyNote | Draft inbox ở tab Card | Processor `CARD_GENERATION` qua `LlmPort`: 1–3 Card, kiểm `sourceQuote` trong slide text + OCR text (không khớp → `SUSPECT`), khử trùng trong Week, lưu prompt version + usage; StudyNote hoãn | Đo tỉ lệ Card được Accept trên dataset thật | 7 | IMPLEMENTED, chờ đo |
| FR-09 | Card moderation | Draft inbox theo Week (`app/(tabs)/cards.tsx`): Accept, Sửa + Accept, Bỏ; trạng thái đang tạo/lỗi + Thử lại, poll 3 giây | `PATCH /cards/{id}` ACCEPT/REJECT (front ≤300, back ≤1000), chuyển trạng thái sai → `CARD_INVALID_TRANSITION`; chỉ ACCEPT đặt lịch ôn đầu tiên | UAT trên Simulator/thiết bị | 7 | IMPLEMENTED, chờ UAT |
| FR-10 | AI providers | Màn `app/ai-provider.tsx` (Cài đặt → AI tạo thẻ): chọn 5 provider dùng key (thêm DeepSeek) và 2 lựa chọn Apple (trên máy, Private Cloud), model, key, base URL, Kiểm tra/Lưu/Xoá | `/me/ai-provider` GET/PUT/DELETE + test; key AES-256-GCM write-only (`last4`); SSRF guard (HTTPS, chặn IP nội bộ sau DNS, không redirect, timeout + giới hạn kích thước); provider hệ thống mặc định | Thử key thật cho từng provider | 7 | IMPLEMENTED, chờ thử key thật |
| FR-11 | Provider probe | Nút Kiểm tra ở `app/ai-provider.tsx` | `POST /me/ai-provider/test` (gọi được + JSON hợp lệ) | Capability matrix hoãn | 7 | PARTIAL (MVP rút gọn đã có) |
| FR-12 | Fallback | Không có | `LlmPort` và các adapter đã có (`server/src/ai/adapters.ts`); chưa có fallback chain | Fallback chain giữa nhiều provider hoãn; MVP chỉ retry có giới hạn trên provider đã chọn | Sau MVP | DEFERRED |
| FR-13 | Quota/usage | Không có | Có global rate limit và job retry; chưa có AI usage | Basic usage/limit cùng card worker; dashboard nâng cao hoãn | 7 | PARTIAL |
| FR-14 | Card scheduling | `card_cache` + `card_review_outbox` (SQLite v9); `reviewCard` tính lịch 1/3/7/14 trên máy; `syncCardReviews` (single-flight) đẩy outbox theo batch 100 rồi làm mới cache, giữ lịch local của thẻ còn event chưa sync | `GET /cards/due`, `POST /reviews/sync`: append-only, idempotent theo `deviceEventId`, lịch theo event mới nhất, bỏ qua thẻ không thuộc user/không `ACCEPTED` | UAT offline → online, 2 thiết bị | 8 | IMPLEMENTED, chờ UAT |
| FR-15 | Flip review | Tab Ôn tập: thẻ `ACCEPTED` trước, ảnh v1 sau, tối đa 10 mục; confidence/3 giây/lật thẻ/3 mức; ôn được offline | Như FR-14 | UAT trên thiết bị | 8 | IMPLEMENTED, chờ UAT |
| FR-16 | Local reminder | `refreshReviewReminder` lấy hạn sớm nhất của ảnh và thẻ; sync khi mở app/đăng nhập rồi đặt lại nhắc | Không cần server lõi | Device regression UAT | 8 | IMPLEMENTED, chờ UAT |
| FR-17 | Heatmap v2 | Có heatmap v1 + labels | Chưa có aggregate CardReview | Chuyển nguồn sang CardReview; chốt quy tắc màu sau MVP nếu cần | 8 | PARTIAL |
| FR-18 | Publish Course Pack | Chia sẻ ảnh v1 đã gỡ (Đợt 8.2) | `Share` photo-first đã gỡ (Đợt 8.2); chia sẻ môn học trong server (Đợt 8.4) chỉ đọc, không phải snapshot pack | Thay bằng chia sẻ môn học trong server; Course Pack (snapshot/version) vẫn nằm ngoài MVP | Sau MVP | REPLACED |
| FR-19 | Import Course Pack | Không có | Không có | Social/Course Pack nằm ngoài MVP | Sau MVP | DEFERRED |
| FR-20 | Report/remove Pack | Report/remove Share đã gỡ (Đợt 8.2) | Báo cáo vi phạm đã gỡ (Đợt 8.2); host dùng công tắc tổng `courseSharing` trong `/admin` | Thay bằng chia sẻ môn học trong server (Đợt 8.4, chỉ đọc); pack moderation nằm ngoài MVP | Sau MVP | REPLACED |
| FR-21 | v1 migration | Có Photo/Review SQLite | Có model Card/Course nhưng chưa migration client | Hoãn theo quyết định 31/10/2026; Photo v1 chạy song song | Sau MVP | DEFERRED |
| FR-23 | Gia sư AI (runtime trên server) | `client/app/tutor/[sessionId].tsx`, thẻ vào ở màn môn học (`client/src/features/tutor/TutorEntry.tsx`), công tắc ở Cài đặt (`TutorSetting.tsx`), tên runtime của server trên thẻ gia sư, lộ trình (roadmap) ở nhiều màn, màn tạo môn học (Đợt 10) | Registry runtime Claude CLI + Codex CLI với runtime mặc định của server (Đợt 10); admin luôn dùng, thành viên khi host mở và tự bật (Đợt 8.1); `/ai/runtimes`, buổi học Probe → PREFS → Plan → Teach qua tool nội bộ, SSE, `/me/tutor` (Đợt 9); `/admin` có tab Runtime và quản lý DB; môn `TUTOR_FREE` dạy theo mục tiêu (Đợt 8.3). Specs: `docs/superpowers/specs/` | Test tự động với fake CLI; còn smoke với CLI thật (Claude, Codex) và UAT thiết bị | 10 | IMPLEMENTED, chờ smoke/UAT |
| FR-22 | Deletion | Có local/account deletion (share deletion đã gỡ, Đợt 8.2); logout/xoá tài khoản xoá cache v5, queue và file upload (K3) | FK v2 cascade; xoá tài khoản xoá prefix `users/<id>/` trên MinIO (K12) | Xoá Course cascade object; UAT | 9 | PARTIAL |

## 3. Truy vết kiến trúc và API

| Hạng mục | Bằng chứng baseline | Khoảng trống v2 | Trạng thái |
|---|---|---|---|
| Expo + SQLite + private files | `client/package.json`, `client/src/db/database.ts`, `client/src/db/migrations.ts` | Course/Week/Deck cache, upload queue, outbox Capture (v7), capture confirm (v8), `card_cache` + outbox review (v9) đã có | IMPLEMENTED |
| Navigation/auth | `client/app/_layout.tsx`, `client/app/login.tsx`, `client/app/auth-settings.tsx`, `client/app/(tabs)/courses.tsx`, `client/app/courses/[courseId].tsx`, `client/app/captures/*` | Auth gate, đăng nhập/đăng ký, Cài đặt trước đăng nhập (đổi URL API), Course/Week/Deck, Capture/xác nhận, tab Card/Ôn tập, `app/ai-provider.tsx`, `app/tutor/*`, `app/shared/*` | PARTIAL |
| Review domain | `client/src/domain/review.ts` | Card-based scheduler và sync | REUSE |
| NestJS modules | `server/src/app.module.ts` | Có admin, ai, ai-provider, auth, captures, cards, courses, decks, jobs, shared, slides, storage, tutor, status, health | IMPLEMENTED |
| Prisma | `server/prisma/schema.prisma` | Có Course/Week/Deck/Slide/Capture/Card/CardReview/ProcessingJob, UserAiProvider, ServerSetting, Tutor*; Highlight, StudyNote, AiUsage, CoursePack chưa có (Post-MVP) | PARTIAL |
| Redis | `docker-compose.yml`, `server/src/jobs/processing-queue.service.ts` | BullMQ ingest chạy; thiếu observability | PARTIAL |
| MinIO | compose, StorageService và DeckIngestProcessor | Deck/page/thumb đã kiểm chứng; xoá theo prefix người dùng khi xoá tài khoản (K12) | PARTIAL |
| Production deploy | `deploy/docker-compose.production.yml`, `server/Dockerfile`, `scripts/setup-server.sh`, `docs/deployment.md` | API + deck-worker/LibreOffice/Poppler có (build fail nếu thiếu tool); readiness kiểm PostgreSQL/Redis/MinIO và `depends_on: redis` (K11); script setup local/production/native; trang `/status` + worker heartbeat; chưa chạy thử trên VPS thật | PARTIAL |
| OpenAPI | `contracts/openapi.yaml` | v0.3.0: mọi endpoint (kể cả `/shared/*`, `/tutor/*`, `/ai/runtimes`, `/admin/*`) đã có implementation; Group/Share/Report đã gỡ | IMPLEMENTED |
| Backup/restore | `deploy/backup.sh`, `deploy/restore.sh` | Deck/Slide objects, queue policy, restore drill | PARTIAL |

## 4. Truy vết NFR

| NFR | Cách kiểm chứng | Baseline | Cần bổ sung |
|---|---|---|---|
| PDF 30 trang <2 phút | Benchmark server thật | PDF 1 trang đã ingest E2E qua Docker worker; chưa có benchmark 30 trang | Dataset, metric và percentile; thêm PPTX/scan/failure fixtures |
| Match <5 giây | Spike có ground truth | Matcher text theo Week đã có unit test; chưa có corpus ảnh thật | OCR/matching benchmark top-1/top-3 |
| AI <30 giây/capture | Provider matrix | Chưa có | Queue/provider timing và timeout |
| Queue local <1 giây | Device benchmark | Photo queue hiện có | Card SQLite benchmark |
| 10 users, 2 AI jobs/user | Load test | Có `deck-worker` BullMQ; chưa có quota job AI | BullMQ concurrency/load suite |
| Encrypted API key | Security test/code review | Đã có: `server/src/ai/key-cipher.ts` (AES-256-GCM, `AI_KEY_ENCRYPTION_KEY`), write-only, `last4` | Kiểm tra log không chứa key; rotation hoãn |
| SSRF defense | Adversarial integration tests | `server/src/ai/url-guard.ts` + `http.test.ts` | Mở rộng test DNS/IP/rebinding/redirect/size/timeout cho `OPENAI_COMPATIBLE` |
| Ownership | Unauthorized API tests | Group/Share RBAC đã gỡ (Đợt 8.2); chia sẻ môn học chỉ đọc qua `/shared/*` | Mọi Course/Week/Slide/Card/Pack resource |
| Privacy/consent | E2E + log/object inspection | Strip metadata cho Share đã gỡ cùng photo share (Đợt 8.2) | Ảnh Capture không rời thiết bị; consent ghi rõ text gửi tới provider |
| Copyright boundary | Manifest/schema tests | Photo share đã gỡ (Đợt 8.2) | Pack must exclude original slide/photo |
| Restart/idempotency | Kill/restart workers | Upload idempotency có thể tái sử dụng | Mọi ProcessingJob/generation/review/import |
| Backup/restore | Restore drill | Có scripts, chưa có bằng chứng drill v2 | PostgreSQL + MinIO v2 objects |
| AI quality | Fixed evaluation set | Chưa có | top-1/top-3, acceptance, factual-error gates |
| Accessibility | VoiceOver/TalkBack/device QA | Một phần labels v1 | UI mới và không chỉ dựa vào màu |

## 5. Quyết định và phụ thuộc

| ID | Nội dung | Ảnh hưởng | Trạng thái |
|---|---|---|---|
| Q1 | Ai cung cấp slide trong pilot? | Upload UX, seed/admin flow | OPEN |
| Q2 | Xác nhận ngày hỗn hợp còn vàng | FR-17/query/UI | PROPOSED P-07 |
| Q3 | Khoảng chờ `MƠ_HỒ` | FR-14 và migration schedule | OPEN; giữ v1 mặc định |
| Q4 | Provider cho pilot | FR-10…13, consent/cost | DECIDED 31/10: người dùng chọn Anthropic/OpenAI/OpenAI-compatible/Gemini bằng key riêng; provider hệ thống mặc định |
| S1 | OCR trên iPhone | Capture/matching, privacy | DECIDED 31/10: chỉ Apple Vision on-device; không có server fallback trong MVP |
| S2 | AI adapter | Card generation | MVP: `LlmPort` + 4 adapter, một cấu hình/người; fallback chain hoãn |
| S3 | Share Extension, migration Photo v1 | Phạm vi | DECIDED 31/10: hoãn post-MVP |
| S4 | Tự gắn slide | FR-06 | DECIDED: không tự gắn; luôn xác nhận slide hoặc `NONE` |
| S5 | Apple Intelligence on-device | FR-10, privacy, chi phí | DECIDED 01/11: thêm `APPLE_ON_DEVICE`, chỉ bật khi máy hỗ trợ (iOS 26+, iPhone 15 Pro trở lên, đã bật Apple Intelligence); model ~3B, context 4K, tiếng Việt từ iOS 26.1. Cần đo tỉ lệ Accept so với provider ngoài trên cùng dataset |
| S6 | Apple PCC và DeepSeek | FR-10, privacy, chi phí | DECIDED 03/11: `APPLE_PCC` là lựa chọn riêng (iOS 27+, Xcode 27.2), cần App Store Small Business Program + managed entitlement PCC của Apple, chưa có thì bị khoá kèm lý do; hạn mức theo ngày (`APPLE_PCC_QUOTA`). `DEEPSEEK` BYOK, JSON mode, tắt thinking, model mặc định `deepseek-flash`; dữ liệu đi tới máy chủ tại Trung Quốc |

## 6. Quality gate và bằng chứng cần lưu

Các ngưỡng là **mục tiêu để đo và báo cáo**, không chặn phát triển.

Rubric chấm Card (một người chấm, ghi tên và ngày):

- **Chấp nhận:** đúng kiến thức, câu hỏi rõ, quote khớp nguồn.
- **Sửa nhẹ:** đúng kiến thức, chỉ sửa câu chữ ≤ 20% nội dung.
- **Loại:** sai kiến thức, không liên quan slide hoặc trùng.
- **Sai kiến thức:** đáp án mâu thuẫn với slide/nguồn.

| Gate | Ngưỡng mục tiêu | Bằng chứng |
|---|---|---|
| Matching top-1 | ≥85% | Dataset 20–30 ảnh có slide đúng, per-sample output, aggregate report |
| Matching top-3 | ≥95% | Như trên |
| Card accepted/light edit | ≥60% | ~30 card, rubric trên, reviewer và report |
| Factual error | ≤5% | Manual review log có source quote |
| Worker reliability | Không tạo trùng khi retry/restart | Integration/chaos test result |
| Privacy | Không có ảnh gốc/key/OCR text trong log; ảnh Capture không có trên server | Inspection + automated assertions |

Mã `K1`–`K16` tham chiếu bảng lỗi đã biết trong [mvp-readiness](mvp-readiness.md); K1–K16 đã sửa, K2/K3/K4/K13/K16 còn chờ UAT thiết bị. Số test, smoke và bằng chứng từng đợt (0–10) nằm ở mvp-readiness và log git; bảng này không lặp lại.

## 7. Thứ tự cập nhật trace

Mỗi thay đổi phải liên kết:

> đặc tả/version → OpenAPI/schema → mã client/server/worker → test case → kết quả chạy → trạng thái nghiệm thu.

Không chuyển `MISSING/PARTIAL` thành “đạt” chỉ vì tài liệu hoặc skeleton đã được tạo. `REUSE` vẫn cần test hồi quy theo dữ liệu Card/Capture v2.
