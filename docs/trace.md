# Ma trận truy vết yêu cầu — StudySnap v2

<<<<<<< Updated upstream
- **Phiên bản:** 1.2 (iPhone-first MVP, đồng bộ quyết định 31/10/2026)
=======
- **Phiên bản:** 1.1 (iPhone-first MVP)
>>>>>>> Stashed changes
- **Ngày rà soát:** 31/10/2026
- **Nguồn:** [đặc tả v2](studysnap-v2-solution-spec.md)
- **Kế hoạch triển khai:** [các bước iPhone-first MVP](iphone-first-mvp-implementation-steps.md) và [migration guide](studysnap-v2-repo-migration-guide.md)
- **Baseline v1:** [tổng quan implementation hiện tại](legacy-v1-notes.md)

## 1. Quy ước trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| `REUSE` | Có thành phần v1 tái sử dụng được nhưng vẫn cần tích hợp/kiểm thử theo v2 |
| `PARTIAL` | Có một phần hành vi gần yêu cầu; mô hình hoặc luồng v2 chưa đủ |
| `MISSING` | Chưa có implementation v2 |
| `BLOCKED` | Chờ quyết định hoặc kết quả spike |
| `DEFERRED` | Ngoài phase v2 hiện tại |

Các trạng thái trên là trạng thái triển khai, không phải kết luận nghiệm thu.

## 2. Truy vết chức năng

| FR | Phạm vi | Client hiện tại | Server hiện tại | Việc cần làm chính | Phase | Trạng thái |
|---|---|---|---|---|---|---|
<<<<<<< Updated upstream
| FR-01 | Course/Week | Auth bắt buộc, SQLite cache, Course list/create/detail và Week selector đã có; logout chưa đưa về màn login và chưa xoá cache theo người dùng (K2, K3); tạo Course ghi đè cache (K7) | Prisma, CRUD và sinh Week/current-week đã chạy live; current week tính theo UTC (K8) | Sửa K2/K3/K7/K8, UAT iPhone, ownership integration test | 2 | PARTIAL |
| FR-02 | Deck ingest | Files picker PDF/PPTX, hàng đợi SQLite và retry/status đã có; file picker chưa được copy sang vùng lưu trữ bền vững (K4), queue chạy chồng (K5), enum `UPLOADED`/`UPLOADING` lệch (K1) | Upload/idempotency/MinIO/BullMQ/LibreOffice/Poppler/Sharp đã chạy E2E với PDF; job treo khi worker chết (K9) | Sửa K1/K4/K5/K9/K10, PPTX/failure fixtures, restart/device UAT; OCR trang scan hoãn | 3/4 | PARTIAL |
| FR-03 | Slide browser | Grid thumbnail theo Week đã có nhưng gán slide của cả Week cho mọi Deck (K6); chưa viewer toàn màn hình/cache offline | Có Slide, list theo Week và signed private image | Viewer/cache, ownership integration test và device UAT | 4 | PARTIAL |
| FR-04 | Context Capture | Camera + ảnh private v1, chưa gắn Week/outbox v2; chưa có Vision module | Có model Capture nhưng chưa có module/API | Capture API/outbox, Week binding, Apple Vision module; ảnh không lên server nên không cần derivative/retention | 5 | PARTIAL |
| FR-05 | Marks/note | Có note v1; chưa có vùng `[0,1]` | Chưa có marks API/schema đầy đủ | Hoãn region editor; note tối thiểu đi cùng Capture/Card | Sau MVP | DEFERRED |
| FR-06 | Slide match | Chưa có OCR/confirmation UI | Có matcher text theo Week, top 4 và signed candidates; unit test | Vision OCR, Capture integration, confirm/`NONE` (không tự gắn), đo top-1/top-3 | 5/6 | PARTIAL |
| FR-07 | Highlight | Không có | Không có | Ngoài lát dọc iPhone-first hiện tại | Sau MVP | DEFERRED |
| FR-08 | Card/StudyNote | Photo vẫn là đơn vị ôn | Có model Card; chưa có generation API/worker; StudyNote hoãn | Card draft 1–3 qua `LlmPort`, sourceQuote verification, SUSPECT, khử trùng trong Week | 7 | PARTIAL |
| FR-09 | Card moderation | Chưa có draft inbox | Chưa có Cards module/API | Accept/Edit+Accept/Reject; chỉ accepted vào schedule | 7 | MISSING |
| FR-10 | AI providers | Không có UI | Chưa có | Một cấu hình/người: Anthropic, OpenAI, OpenAI-compatible, Gemini; key AES-GCM write-only; SSRF guard; provider hệ thống mặc định | 7 | MISSING |
| FR-11 | Provider probe | Không có | Không có | MVP: nút kiểm tra kết nối + JSON hợp lệ; capability matrix hoãn | 7 | MISSING |
| FR-12 | Fallback | Không có | Chưa có LlmPort/provider adapter | Fallback chain giữa nhiều provider hoãn; MVP chỉ retry có giới hạn trên provider đã chọn | Sau MVP | DEFERRED |
=======
| FR-01 | Course/Week | Auth bắt buộc, SQLite cache, Course list/create/detail và Week selector đã có; chưa UAT thiết bị | Prisma, CRUD và sinh Week/current-week đã chạy live | UAT iPhone, ownership integration test và hoàn thiện trạng thái ngoài kỳ | 2 | PARTIAL |
| FR-02 | Deck ingest | Files picker PDF/PPTX, hàng đợi SQLite và retry/status đã có; file picker chưa được copy sang vùng lưu trữ bền vững và chưa UAT restart/device | Upload/idempotency/MinIO/BullMQ/LibreOffice/Poppler/Sharp đã chạy E2E với PDF | Copy file bền vững, PPTX/failure fixtures, OCR trang scan, restart/device UAT | 3/4 | PARTIAL |
| FR-03 | Slide browser | Grid thumbnail theo Week đã có; chưa viewer toàn màn hình/cache offline | Có Slide, list theo Week và signed private image | Viewer/cache, ownership integration test và device UAT | 4 | PARTIAL |
| FR-04 | Context Capture | Camera + ảnh private v1, chưa gắn Week/outbox v2 | Có model Capture nhưng chưa có module/API | Capture API/outbox, Week binding, derivative consent và retention | 5 | PARTIAL |
| FR-05 | Marks/note | Có note v1; chưa có vùng `[0,1]` | Chưa có marks API/schema đầy đủ | Hoãn region editor; note tối thiểu đi cùng Capture/Card | Sau MVP | DEFERRED |
| FR-06 | Slide match | Chưa có OCR/confirmation UI | Có matcher text theo Week, top 4 và signed candidates; unit test | Vision OCR + fallback, Capture integration, confirm/`NONE`, corpus gate | 5/6 | PARTIAL |
| FR-07 | Highlight | Không có | Không có | Ngoài lát dọc iPhone-first hiện tại | Sau MVP | DEFERRED |
| FR-08 | Card/StudyNote | Photo vẫn là đơn vị ôn | Có model Card; chưa có generation API/worker; StudyNote hoãn | Single-provider card draft 1–3, sourceQuote verification, SUSPECT | 7 | PARTIAL |
| FR-09 | Card moderation | Chưa có draft inbox | Chưa có Cards module/API | Accept/Edit+Accept/Reject; chỉ accepted vào schedule | 7 | MISSING |
| FR-10 | AI providers | Không có UI | MVP dùng một provider hệ thống | BYOK/provider CRUD không thuộc MVP | Sau MVP | DEFERRED |
| FR-11 | Provider probe | Không có | Không có | Probe/capability matrix không thuộc MVP | Sau MVP | DEFERRED |
| FR-12 | Fallback | Không có | Chưa có LlmPort/provider adapter | MVP chỉ cần một adapter + retry có giới hạn; multi-provider hoãn | 7 | DEFERRED |
>>>>>>> Stashed changes
| FR-13 | Quota/usage | Không có | Có global rate limit và job retry; chưa có AI usage | Basic usage/limit cùng card worker; dashboard nâng cao hoãn | 7 | PARTIAL |
| FR-14 | Card scheduling | Scheduler Photo 1/3/7/14 có thể tái dùng | Có model CardReview append-only; chưa có sync API | Card cache, deviceEventId sync và accepted-card schedule | 8 | PARTIAL |
| FR-15 | Flip review | Confidence/3 giây/grade/queue 10 trên Photo | Chưa có due/review sync API | Đổi nguồn sang accepted Card và hỗ trợ offline | 8 | PARTIAL |
| FR-16 | Local reminder | Scheduling cục bộ đã có trên Photo | Không cần server lõi | Đổi nguồn Photo→Card và device regression UAT | 8 | PARTIAL |
| FR-17 | Heatmap v2 | Có heatmap v1 + labels | Chưa có aggregate CardReview | Chuyển nguồn sang CardReview; chốt quy tắc màu sau MVP nếu cần | 8 | PARTIAL |
| FR-18 | Publish Course Pack | Chia sẻ ảnh v1 | `Share` photo-first | Social/Course Pack nằm ngoài MVP | Sau MVP | DEFERRED |
| FR-19 | Import Course Pack | Không có | Không có | Social/Course Pack nằm ngoài MVP | Sau MVP | DEFERRED |
| FR-20 | Report/remove Pack | Có report/remove Share | Group/Admin/RBAC tái sử dụng được | Pack moderation nằm ngoài MVP | Sau MVP | DEFERRED |
<<<<<<< Updated upstream
| FR-21 | v1 migration | Có Photo/Review SQLite | Có model Card/Course nhưng chưa migration client | Hoãn theo quyết định 31/10/2026; Photo v1 chạy song song | Sau MVP | DEFERRED |
| FR-22 | Deletion | Có local/account/share deletion; chưa xoá bảng cache v5 (K3) | FK v2 có một phần; xoá tài khoản chưa xoá object Deck/Slide (K12) | Course/account cascade, MinIO cleanup theo prefix người dùng | 9 | PARTIAL |
=======
| FR-21 | v1 migration | Có Photo/Review SQLite | Có model Card/Course nhưng chưa migration client | Migration cộng dồn/idempotent, “Chưa phân loại”, PHOTO compatibility | 8 | MISSING |
| FR-22 | Deletion | Có local/account/share deletion | FK v2 có một phần; chưa cleanup toàn bộ object Deck/Capture | Course/account cascade, MinIO cleanup, derivative retention tests | 9 | PARTIAL |
>>>>>>> Stashed changes

## 3. Truy vết kiến trúc và API

| Hạng mục | Bằng chứng baseline | Khoảng trống v2 | Trạng thái |
|---|---|---|---|
| Expo + SQLite + private files | `client/package.json`, `client/src/db/database.ts`, `client/src/db/migrations.ts` | Course/Week/Deck cache + upload queue đã có; thiếu Capture/Card migration/outbox v2 | PARTIAL |
| Navigation/auth | `client/app/_layout.tsx`, `client/app/login.tsx`, `client/app/(tabs)/courses.tsx`, `client/app/courses/[courseId].tsx` | Auth gate và Course/Week/Deck routes có; thiếu Capture confirmation/Card routes | PARTIAL |
| Review domain | `client/src/domain/review.ts` | Card-based scheduler và sync | REUSE |
| NestJS modules | `server/src/app.module.ts` | Có Course/Deck/Job/Slide; thiếu Capture/Card/Review | PARTIAL |
| Prisma | `server/prisma/schema.prisma` | Có Course/Week/Deck/Slide/Capture/Card/CardReview/ProcessingJob; entity sau-MVP chưa có | PARTIAL |
| Redis | `docker-compose.yml`, `server/src/jobs/processing-queue.service.ts` | BullMQ ingest chạy; thiếu observability và các job Capture/Card | PARTIAL |
<<<<<<< Updated upstream
| MinIO | compose, StorageService và DeckIngestProcessor | Deck/page/thumb đã kiểm chứng; thiếu cascade cleanup (K12) | PARTIAL |
| Production deploy | `deploy/docker-compose.production.yml`, `server/Dockerfile` | API + deck-worker/LibreOffice/Poppler có; thiếu processor Card, readiness Redis/MinIO và `depends_on: redis` (K11) | PARTIAL |
| OpenAPI | `contracts/openapi.yaml` | v0.2.0: Course/Deck/Slide/Job đã có implementation; Capture/Card/Review/AI provider/health đã mô tả, chưa có implementation | PARTIAL |
=======
| MinIO | compose, StorageService và DeckIngestProcessor | Deck/page/thumb đã kiểm chứng; thiếu temp derivative retention/cascade cleanup | PARTIAL |
| Production deploy | `deploy/docker-compose.production.yml`, `server/Dockerfile` | API + deck-worker/LibreOffice/Poppler có; thiếu worker Capture/Card và health check | PARTIAL |
| OpenAPI | `contracts/openapi.yaml` | Course/Deck/Slide/Job đã mô tả và local refs đã kiểm tra; thiếu API Capture/Card/Review tiếp theo | PARTIAL |
>>>>>>> Stashed changes
| Backup/restore | `deploy/backup.sh`, `deploy/restore.sh` | Deck/Slide objects, queue policy, restore drill | PARTIAL |

## 4. Truy vết NFR

| NFR | Cách kiểm chứng | Baseline | Cần bổ sung |
|---|---|---|---|
| PDF 30 trang <2 phút | Benchmark server thật | PDF 1 trang đã ingest E2E qua Docker worker; chưa có benchmark 30 trang | Dataset, metric và percentile; thêm PPTX/scan/failure fixtures |
| Match <5 giây | Spike có ground truth | Matcher text theo Week đã có unit test; chưa có corpus ảnh thật | OCR/matching benchmark top-1/top-3 |
| AI <30 giây/capture | Provider matrix | Chưa có | Queue/provider timing và timeout |
| Queue local <1 giây | Device benchmark | Photo queue hiện có | Card SQLite benchmark |
| 10 users, 2 AI jobs/user | Load test | Chưa có workers | BullMQ concurrency/load suite |
<<<<<<< Updated upstream
| Encrypted API key | Security test/code review | Chưa có key store | AES-256-GCM, write-only, `last4`, no plaintext logs; rotation hoãn |
| SSRF defense | Adversarial integration tests | Chưa có custom endpoints | Bắt buộc vì có `OPENAI_COMPATIBLE`: DNS/IP/rebinding/redirect/size/timeout tests |
| Ownership | Unauthorized API tests | Có Group/Share RBAC | Mọi Course/Week/Slide/Card/Pack resource |
| Privacy/consent | E2E + log/object inspection | Có strip metadata cho Share | Ảnh Capture không rời thiết bị; consent ghi rõ text gửi tới provider |
=======
| Encrypted API key | Security test/code review | Chưa có key store | AES-GCM, rotation strategy, no plaintext logs |
| SSRF defense | Adversarial integration tests | Chưa có custom endpoints | DNS/IP/rebinding/redirect/size/timeout tests |
| Ownership | Unauthorized API tests | Có Group/Share RBAC | Mọi Course/Week/Slide/Card/Pack resource |
| Privacy/consent | E2E + log/object inspection | Có strip metadata cho Share | Derivative consent, provider disclosure, retention |
>>>>>>> Stashed changes
| Copyright boundary | Manifest/schema tests | Share chứa ảnh | Pack must exclude original slide/photo |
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
<<<<<<< Updated upstream
| Q4 | Provider cho pilot | FR-10…13, consent/cost | DECIDED 31/10: người dùng chọn Anthropic/OpenAI/OpenAI-compatible/Gemini bằng key riêng; provider hệ thống mặc định |
| S1 | OCR trên iPhone | Capture/matching, privacy | DECIDED 31/10: chỉ Apple Vision on-device; không có server fallback trong MVP |
| S2 | AI adapter | Card generation | MVP: `LlmPort` + 4 adapter, một cấu hình/người; fallback chain hoãn |
| S3 | Share Extension, migration Photo v1 | Phạm vi | DECIDED 31/10: hoãn post-MVP |
| S4 | Tự gắn slide | FR-06 | DECIDED: không tự gắn; luôn xác nhận slide hoặc `NONE` |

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

Mã `K1`–`K13` tham chiếu bảng lỗi đã biết trong [mvp-readiness](mvp-readiness.md).
=======
| Q4 | Provider cho pilot | FR-10…13, consent/cost | DECIDED: một provider hệ thống; BYOK hoãn |
| S1 | OCR trên iPhone | Capture/matching, privacy | DECIDED: Apple Vision trước, server fallback khi thiếu text/confidence thấp |
| S2 | AI adapter | Card generation | MVP: `LlmPort` với một provider; fallback chain hoãn |

## 6. Quality gate và bằng chứng cần lưu

| Gate | Ngưỡng đề xuất | Bằng chứng |
|---|---|---|
| Matching top-1 | ≥85% | Dataset/version, per-sample output, aggregate report |
| Matching top-3 | ≥95% | Như trên |
| Card accepted/light edit | ≥60% | Rubric, reviewer, sample size và report |
| Factual error | ≤5% | Manual review log có source quote |
| Worker reliability | Không tạo trùng khi retry/restart | Integration/chaos test result |
| Privacy | Không có ảnh gốc/key/OCR text trong log/Pack | Inspection + automated assertions |
>>>>>>> Stashed changes

## 7. Thứ tự cập nhật trace

Mỗi thay đổi phải liên kết:

> đặc tả/version → OpenAPI/schema → mã client/server/worker → test case → kết quả chạy → trạng thái nghiệm thu.

Không chuyển `MISSING/PARTIAL` thành “đạt” chỉ vì tài liệu hoặc skeleton đã được tạo. `REUSE` vẫn cần test hồi quy theo dữ liệu Card/Capture v2.
