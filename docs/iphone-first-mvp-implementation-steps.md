# StudySnap — các bước triển khai MVP iPhone-first

- **Ngày lập:** 30/10/2026; cập nhật quyết định phạm vi 31/10/2026
- **Mục đích:** cung cấp bản đồ triển khai ngắn gọn, giúp theo dõi đúng trọng tâm trước khi sửa diện rộng client và server.
- **Đặc tả liên quan:** [StudySnap v2](studysnap-v2-solution-spec.md)
- **Phân tích repository:** [Migration guide](studysnap-v2-repo-migration-guide.md)

## 1. Đích đến của MVP

MVP chỉ hoàn thiện một vòng giá trị:

> **Đăng nhập → tạo môn và tuần → nhập PDF/PPTX → chụp ảnh → khớp và xác nhận slide → sinh thẻ AI nháp → duyệt → ôn tập.**

### Phạm vi bắt buộc

- iPhone là nền tảng đầu tiên; dùng development/production build, không phụ thuộc Expo Go.
- Người dùng phải đăng nhập.
- Khi tạo Course, hệ thống tự sinh Week theo ngày bắt đầu và số tuần.
- Nhập PDF/PPTX từ Files.
- Server xử lý PDF/PPTX; iPhone không chuyển đổi hoặc tách trang.
- OCR Capture chỉ bằng Apple Vision on-device; server chỉ nhận OCR text, không nhận ảnh Capture.
- Hệ thống gợi ý slide nhưng người dùng phải xác nhận hoặc chọn “Không thuộc slide”.
- AI tạo Card nháp có nguồn; người dùng Accept/Edit/Reject.
- Người dùng chọn một AI provider (Claude, OpenAI, OpenAI-compatible, Gemini) bằng API key riêng; có provider hệ thống mặc định.
- Chỉ Card được chấp nhận mới vào lịch ôn.

### Chủ động hoãn

- Study Note và Highlight editor nâng cao.
- Course Pack, marketplace và thay đổi Social.
- Android/web production parity.
- Widget mới.
- Fallback chain giữa nhiều provider, ma trận capabilities và dashboard usage.
- iOS Share Extension (Files picker đã đủ cho MVP).
- OCR server: fallback cho Capture và OCR trang PDF scan.
- Migration Photo v1 sang Card `PHOTO`; Photo v1 tiếp tục chạy song song.
- Tự duyệt Card và mở rộng matching sang Tuần kề.
- Embedding/CLIP, realtime job update và multi-device sync đầy đủ.

---

## 2. Thứ tự triển khai tổng thể

> **Quy ước checkbox:** `[x]` nghĩa là mục đó đã có code và test tự động trong repo. Một **bước** chỉ hoàn thành khi đạt mục “Hoàn thành khi” và qua E2E/UAT theo mục 14. Trạng thái nghiệm thu xem [mvp-readiness](mvp-readiness.md).

| Bước | Trọng tâm | Kết quả cần đạt |
|---|---|---|
| 0 | Spike kỹ thuật | Chứng minh ingest, OCR, matching và Card AI khả thi |
| 1 | Contract và dữ liệu | OpenAPI, Prisma và trạng thái nghiệp vụ ổn định |
| 2 | Course/Week | Người dùng đăng nhập, tạo môn và tự có các tuần |
| 3 | Deck/Slide server | Upload PDF/PPTX và nhận danh sách slide đã xử lý |
| 4 | Nhập tài liệu trên iPhone | Files picker (Share Sheet hoãn) |
| 5 | Capture và OCR on-device | Ảnh lưu an toàn; Apple Vision, chỉ gửi text |
| 6 | Matching và xác nhận | Top candidates trong Week, không tự gắn sai |
| 7 | AI provider và Card AI nháp | Cấu hình provider, sinh, kiểm chứng nguồn và duyệt Card |
| 8 | Ôn tập Card | Accepted Card dùng scheduler; Photo v1 giữ nguyên song song |
| 9 | Pilot và vận hành | Device UAT, NFR, backup/restore và quality gate |

---

## 3. Bước 0 — Spike trước khi xây nhiều giao diện

### Việc cần làm

- [ ] Chuẩn bị bộ dữ liệu nhỏ gồm PDF/PPTX thật, ảnh chụp slide và đáp án slide đúng.
- [ ] Thử chuyển PPTX sang PDF bằng LibreOffice headless.
- [ ] Thử lấy text và ảnh từng trang bằng Poppler.
- [ ] Thử Apple Vision OCR với ảnh tiếng Việt/Anh trên iPhone cũ và mới.
- [ ] Thử matching theo token/TF-IDF/fuzzy coverage trong phạm vi một Week.
- [ ] Thử sinh 1–3 Card JSON có `sourceQuote` từ slide text/OCR text.
- [ ] Ghi thời gian, độ chính xác và lỗi theo từng mẫu.

### Mục tiêu chất lượng (đo và báo cáo, không chặn phát triển)

Dataset tối thiểu: 20–30 ảnh chụp có slide đúng đã biết và khoảng 30 card được chấm theo rubric trong [trace](trace.md). Mục tiêu:

- top-1 matching từ 85%;
- top-3 matching từ 95%;
- Card chấp nhận hoặc chỉ sửa nhẹ từ 60%;
- Card sai kiến thức trong mẫu thủ công không quá 5%.

Nếu chưa đạt, ghi số đo thật, ưu tiên sửa chuẩn hóa text và scoring. Chưa thêm embedding/CLIP ngay.

---

## 4. Bước 1 — Chốt OpenAPI và mô hình dữ liệu

### Server entities tối thiểu

- [x] `Course`
- [x] `Week`
- [x] `Deck`
- [x] `Slide`
- [x] `Capture`
- [x] `Card`
- [x] `CardReview`
- [x] `ProcessingJob`

### Trạng thái cần chốt

- Deck: `UPLOADED`, `PROCESSING`, `READY`, `FAILED`.
- Capture match: `PENDING`, `SUGGESTED`, `CONFIRMED`, `NONE`.
- Card: `DRAFT`, `ACCEPTED`, `REJECTED`.
- Card flag: `OK`, `SUSPECT`.
- Job: `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED` (hết quota là `FAILED` + `AI_QUOTA_EXCEEDED`).
- Job kind: `DECK_INGEST`, `CAPTURE_OCR` (không dùng trong MVP), `SLIDE_MATCH`, `CARD_GENERATION`.
- AI provider type: `ANTHROPIC`, `OPENAI`, `OPENAI_COMPATIBLE`, `GEMINI`, `DEEPSEEK` (Đợt 6), `APPLE_ON_DEVICE` (Đợt 5) và `APPLE_PCC` (Đợt 6); hai lựa chọn Apple không có key, job `runsOnDevice`, iPhone tự sinh thẻ.

### API tối thiểu

- [x] Course CRUD/list và Week list/current.
- [x] Upload Deck, đọc Deck status và danh sách Slide.
- [x] Tạo Capture, yêu cầu matching, xác nhận Slide hoặc `NONE`.
- [x] Đọc và cập nhật Card nháp.
- [x] Đọc Card đến hạn và đồng bộ CardReview.
- [x] Đọc ProcessingJob status.
- [x] Đọc, lưu, xoá và kiểm tra cấu hình AI provider của người dùng (`/me/ai-provider`).
- [x] Nguồn và nộp Card nháp sinh trên iPhone (`GET /captures/:id/card-source`, `POST /captures/:id/cards/drafts`).

### Hoàn thành khi

- `contracts/openapi.yaml` mô tả đầy đủ lát dọc MVP.
- Prisma migration chạy được trên database sạch và database hiện có.
- Ownership, idempotency và error code đã được định nghĩa trước khi viết UI.

---

## 5. Bước 2 — Đăng nhập bắt buộc và Course/Week

### Server

- [x] Thêm module Course/Week.
- [x] Khi tạo Course, sinh Week 1–N trong một transaction.
- [x] Tính Week hiện tại theo ngày server.
- [x] Tính Week hiện tại theo múi giờ người dùng (mặc định `Asia/Ho_Chi_Minh`), không theo UTC.
- [x] Kiểm tra mọi Course/Week thuộc người dùng đang đăng nhập.

### Client

- [x] Chặn các route học tập nếu chưa có session.
- [x] Tạo Course list/create/detail.
- [x] Course form gồm tên, mã tùy chọn, ngày bắt đầu và số tuần.
- [x] Thêm Week selector; mặc định Week hiện tại nhưng cho đổi tay.
- [x] Cache Course/Week trong SQLite.
- [x] Logout, refresh thất bại và xoá tài khoản đều đưa app về màn đăng nhập và xoá cache/queue theo người dùng.
- [x] Nhớ Course/Week dùng gần nhất cho camera (`lastCaptureCourseId/WeekId`); import luôn chạy trong màn Week.
- [x] Màn đăng nhập có tạo tài khoản và hiển thị máy chủ đang dùng; Cài đặt trước đăng nhập gồm ngôn ngữ, giao diện và Dev mode đổi URL API (`client/app/auth-settings.tsx`).

### Hoàn thành khi

Người dùng đăng nhập, tạo Course và thấy đầy đủ các Week được sinh tự động; camera/import luôn biết Course và Week mục tiêu.

---

## 6. Bước 3 — Pipeline PDF/PPTX trên server

### API

- [x] Nhận multipart upload với idempotency key.
- [x] Kiểm tra quyền, magic bytes, MIME, dung lượng và phần mở rộng.
- [x] Lưu file nguồn private vào MinIO.
- [x] Tạo Deck và enqueue job; API không xử lý tài liệu trực tiếp.

### Worker

- [x] Tách API process và worker process.
- [x] Dùng BullMQ với Redis hiện có.
- [x] PPTX → PDF bằng LibreOffice headless.
- [x] PDF → page text, page image và thumbnail bằng Poppler.
- [x] Lưu Slide theo đúng thứ tự.
- [ ] Trang không có text được đánh dấu (OCR server cho trang scan hoãn post-MVP).
- [x] Có timeout, retry, error code và cleanup thư mục tạm.
- [x] Chỉ đánh `FAILED` ở lần thử cuối; reconcile job `RUNNING` bị treo khi worker chết.
- [x] Mỗi job LibreOffice dùng `-env:UserInstallation` riêng.
- [x] Retry không sinh Slide trùng.

### Self-host

- [x] Thêm LibreOffice, Poppler và font cần thiết vào worker image.
- [x] Cấu hình concurrency thấp và resource limits.
- [x] `/health/ready` kiểm tra cả Redis và MinIO.
- [x] Thêm worker health/heartbeat: worker probe LibreOffice/Poppler lúc khởi động và gửi heartbeat Redis; xem trên `/status` (`docs/deployment.md`).
- [ ] Backup bao gồm PostgreSQL và MinIO objects mới.

### Hoàn thành khi

Một PDF và một PPTX khoảng 30 trang đều chuyển từ upload sang `READY`, có đủ thumbnail, ảnh trang và text; API vẫn phản hồi bình thường trong lúc worker chạy.

---

## 7. Bước 4 — Nhập tài liệu trên iPhone

### 4A. Files picker

- [x] Thêm `expo-document-picker`.
- [x] Nút “Nhập slide” trong Week nhận PDF/PPTX.
- [ ] Hiển thị tên, loại, dung lượng và Course/Week trước khi upload.
- [x] Upload queue SQLite có idempotency key và retry/backoff.
- [x] Copy file đã chọn vào `documentDirectory` trước khi đưa vào queue; xoá sau khi upload xong.
- [x] Khoá chống chạy chồng `processDeckUploadQueue`.
- [x] Hiển thị `UPLOADED/PROCESSING/READY/FAILED` và nút retry phù hợp.

### 4B. Share Sheet — hoãn post-MVP

- Tạo iOS Share Extension nhận PDF/PPTX.
- Extension chỉ copy file và manifest vào App Group.
- Main app đọc inbox rồi yêu cầu đăng nhập/chọn Course/Week.
- Main app đưa file vào cùng upload queue với Files picker.
- Dọn inbox sau khi nhận file an toàn.
- Xử lý app đóng, chưa đăng nhập, nhiều file, file trùng và extension bị kill.

### Hoàn thành khi

Một tài liệu từ Files đi vào pipeline, không bị upload trùng và người dùng luôn biết tài liệu thuộc môn/tuần nào.

---

## 8. Bước 5 — Capture và OCR on-device

### Client

- [x] Giữ ảnh gốc trong app-private storage (`documentDirectory/slide-captures/`).
- [x] Capture luôn có Course/Week trước khi lưu.
- [x] Thêm Expo native module dùng `VNRecognizeTextRequest` (`client/modules/vision-ocr`; chờ UAT trên dev build).
- [x] Vision trả text, confidence và lỗi `ERR_VISION_OCR`; JS quy lỗi/rỗng về `ocrSource: NONE`.
- [x] Chạy OCR ngoài UI/JS thread (`DispatchQueue.global`).
- [x] Chỉ gửi OCR text và metadata lên server; ảnh không rời thiết bị.
- [x] OCR rỗng/lỗi thì vẫn lưu Capture và cho chọn slide tay hoặc `NONE`.
- [x] Capture vẫn lưu được khi offline hoặc OCR lỗi (outbox SQLite `capture_jobs`, migration v7).

### Server

- [x] `CapturesModule`: tạo Capture (metadata + OCR text, idempotency key), đọc theo Week, xác nhận slide hoặc `NONE`.
- [x] Gọi lại matcher hiện có (`SlidesService.matchInWeek`) khi tạo Capture; Deck chưa `READY` thì để `PENDING` và match lại khi ingest xong.
- OCR server fallback và object tạm có retention: hoãn post-MVP.

### Hoàn thành khi

Capture không mất khi app bị kill/mất mạng (thử ít nhất 5 lần kill/offline); OCR Vision chạy trên thiết bị và chỉ text được gửi lên server.

---

## 9. Bước 6 — Matching và xác nhận Slide

### Server matcher

- [x] Chuẩn hóa Unicode, chữ thường và dấu câu nhưng giữ dấu tiếng Việt.
- [x] Chỉ tìm Slide trong Week đã chọn.
- [x] Kết hợp TF-IDF/token cosine, OCR-to-slide coverage và fuzzy token overlap.
- [x] Trả tối đa bốn candidate với score, thumbnail và excerpt.
- [x] Không trả kết quả chắc chắn giả khi dữ liệu quá yếu.

### Client confirmation

- [x] Hiển thị ảnh chụp và đề xuất chính.
- [x] Hiển thị tối đa ba lựa chọn khác.
- [x] Bắt buộc chọn một Slide hoặc “Không thuộc slide”.
- [x] Không tự confirm trong MVP.
- [x] Nếu Deck chưa `READY`, để Capture chờ rồi tự match lại (`rematchPendingCaptures` khi Deck READY).
- [x] Confirmation idempotent.

### Hoàn thành khi

Người dùng có thể sửa mọi gợi ý sai trước khi AI tạo Card; kết quả top-1/top-3 đạt quality gate trên dataset thật.

---

## 10. Bước 7 — AI provider, Card AI nháp và duyệt

### Server/worker

- [x] Tạo `LlmPort` và bốn adapter mỏng: Anthropic, OpenAI, OpenAI-compatible, Google Gemini; dùng chung prompt và JSON schema.
- [x] Một cấu hình provider mỗi người dùng; provider hệ thống (secret/env) là mặc định khi chưa cấu hình.
- [x] API key mã hoá AES-256-GCM (master key qua env), write-only, chỉ trả `last4`; không log key.
- [x] SSRF guard cho base URL `OPENAI_COMPATIBLE`: chỉ HTTPS, chặn IP private/loopback/link-local/metadata sau khi resolve DNS, không theo redirect, giới hạn timeout/kích thước response.
- [x] Endpoint kiểm tra kết nối: gọi được và trả JSON đúng schema.
- [x] Input gồm Slide text và OCR text; không gửi ghi chú và ảnh.
- [x] Sinh tối đa 1–3 Card mỗi Capture.
- [x] Structured output bắt buộc `front`, `back`, `sourceQuote`.
- [x] Validate schema và kiểm tra quote nằm trong nguồn.
- [x] Quote không kiểm chứng được → `SUSPECT`.
- [x] Loại Card trùng trong cùng Week.
- [x] Lưu prompt/schema version và usage cơ bản.

### Client

- [x] Màn Settings chọn provider, nhập key/model/base URL và nút “Kiểm tra”.
- [x] Draft inbox theo Week.
- [ ] Xem câu hỏi, đáp án, nguồn và Slide/Capture liên quan. (Đã hiện câu hỏi, đáp án, `sourceQuote`, Course/Week; chưa hiện ảnh Slide/Capture — làm ở đợt đánh bóng UI.)
- [x] Accept, Edit rồi Accept, hoặc Reject.
- [x] Chỉ Accept mới tạo lịch ôn đầu tiên (`reviewStep 0`, `nextReviewAt` +1 ngày; màn ôn Card ở Bước 8).

### Hoàn thành khi

Người dùng luôn kiểm soát Card trước khi học; Card không có nguồn hợp lệ được cảnh báo rõ và không âm thầm coi là chính xác.

---

## 11. Bước 8 — Ôn tập Card

- [x] Chuyển review queue sang Card `ACCEPTED` (thẻ trước, ảnh v1 sau).
- [x] Tái sử dụng scheduler 1/3/7/14, confidence, chờ 3 giây và queue tối đa 10.
- [x] Card cache (`card_cache`, SQLite v9) cho phép mở phiên ôn offline; thời gian mở phiên < 1 giây chưa đo trên thiết bị.
- [x] CardReview là event append-only, có device event ID (`POST /reviews/sync` idempotent; outbox `card_review_outbox`).
- [x] Photo v1 và lịch sử ôn giữ nguyên, chạy song song; không xoá bảng/luồng v1. (Đợt 8.3 đã bỏ luồng chụp Photo v1 khỏi tab Chụp; ảnh cũ xem ở "Thư viện ảnh cũ" và vẫn được ôn.)
- Migration Photo v1 thành Card `PHOTO`: hoãn post-MVP.

### Hoàn thành khi

Card `ACCEPTED` ôn được offline qua scheduler 1/3/7/14; Photo v1 vẫn hoạt động như trước.

---

## 12. Bước 9 — Pilot và vận hành

### Kiểm thử thiết bị

- [ ] Một iPhone cũ trong phạm vi hỗ trợ và một iPhone mới.
- [ ] Files picker từ Files/iCloud Drive.
- [ ] Camera/Vision ở ảnh rõ, mờ, loá, tiếng Việt và tiếng Anh.
- [ ] Chụp offline, kill/reopen app và resume queue.
- [ ] Notification và phiên ôn offline.

### Kiểm thử server

- [ ] Load test khi ingest và sinh Card chạy đồng thời.
- [ ] Worker restart/idempotency test.
- [ ] Ownership và truy cập trái quyền.
- [ ] File hỏng, password, quá lớn và timeout.
- [ ] PostgreSQL + MinIO backup/restore drill.
- [ ] Kiểm tra log không chứa API key, ảnh hoặc OCR text nhạy cảm.
- [ ] Xoá tài khoản xoá cả object Deck/Slide trên MinIO.
- [ ] Test SSRF cho base URL OpenAI-compatible.

### Quyết định pilot

Chỉ pilot khi:

- ingest PDF/PPTX ổn định;
- đã đo và báo cáo matching top-1/top-3 trên dataset;
- đã đo và báo cáo tỉ lệ Card được chấp nhận và sai kiến thức;
- không mất Capture khi offline/app kill;
- retry không tạo dữ liệu trùng;
- luồng xoá và restore đã được kiểm thử.

---

## 13. Trọng tâm gần nhất

Thứ tự công việc ngay sau tài liệu này:

Course/Week, Deck ingest và Files picker đã có code (xem checkbox). Thứ tự tiếp theo:

1. **Sửa lỗi đã biết** trong [mvp-readiness](mvp-readiness.md) (auth gate, cache theo người dùng, file bền vững, enum Deck, múi giờ, job treo).
2. **Bổ sung OpenAPI** cho Capture, Card, Review và AI provider.
3. **Capture + Vision OCR + màn xác nhận slide.**
4. **AI provider (BYOK) + Card AI nháp + duyệt.**
5. **Ôn Card `ACCEPTED`.**
6. **Dataset nhỏ, đo matching/Card và device UAT.**

Không làm Share Extension, widget mới hoặc migration Photo v1 trong MVP.

## 14. Cách theo dõi tiến độ

Checkbox từng mục được tick khi có code và test tự động. Mỗi **bước** chỉ được coi là hoàn tất khi có đủ:

- contract/schema;
- implementation client/server/worker liên quan;
- automated test;
- kết quả chạy thực tế;
- kiểm tra security/privacy tương ứng;
- cập nhật [ma trận truy vết](trace.md).

Có code hoặc có màn hình chưa đồng nghĩa đã hoàn thành nếu chưa qua luồng end-to-end và tiêu chí của bước.
