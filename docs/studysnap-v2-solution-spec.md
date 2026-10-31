# StudySnap v2 — đặc tả giải pháp và kỹ thuật

<<<<<<< Updated upstream
- **Phiên bản:** 1.1 (nháp, đã đồng bộ quyết định MVP 31/10/2026)
- **Ngày chuẩn hóa:** 30/10/2026; cập nhật 31/10/2026
=======
- **Phiên bản:** 1.0 (nháp)
- **Ngày chuẩn hóa:** 30/10/2026
>>>>>>> Stashed changes
- **Trạng thái:** kiến trúc đích; chưa phải mô tả phần mềm đã triển khai
- **Thay thế:** các phần giải pháp, chức năng, kiến trúc và NFR của đặc tả v1
- **Không thay thế:** cơ sở lý thuyết và danh sách tài liệu tham khảo
- **Triển khai:** xem [hướng dẫn chuyển đổi repository](studysnap-v2-repo-migration-guide.md)
- **Hiện trạng v1:** xem [tổng quan implementation hiện tại](legacy-v1-notes.md)
<<<<<<< Updated upstream
- **Phạm vi MVP:** xem [các bước iPhone-first](iphone-first-mvp-implementation-steps.md). Hạng mục ghi **Post-MVP** trong tài liệu này là kiến trúc đích, không phải yêu cầu nghiệm thu MVP.
=======
>>>>>>> Stashed changes

## 1. Mục tiêu và ranh giới

StudySnap v2 biến ảnh chụp tại lớp và slide đã nạp thành điểm nhấn, tài liệu ôn và thẻ ôn có nguồn dẫn, sau đó đưa các thẻ đã được người học chấp nhận vào lịch ôn ngắt quãng.

Luồng chính:

> Khoá học → Tuần → nạp slide → chụp theo ngữ cảnh → OCR và khớp slide → sinh điểm nhấn/thẻ → duyệt → ôn → chia sẻ gói khoá học đã cá nhân hoá.

Ngoài phạm vi hiện tại: AI chạy hoàn toàn trên thiết bị, mua hộ gói AI, chợ khoá học công khai, chấm điểm tự động, web chính thức, chat và bình luận. Widget được hoãn sau v2.

## 2. Quyết định sản phẩm

### 2.1 Đã chốt

| ID | Quyết định |
|---|---|
| D-01 | Giữ thao tác chụp ảnh tại giảng đường. |
| D-02 | Slide tổ chức theo Khoá học và Tuần. |
| D-03 | AI là lõi: OCR, khớp slide, nhận diện nội dung quan trọng, sinh tài liệu và thẻ. |
| D-04 | Thẻ tập trung vào nội dung quan trọng, có trích đoạn nguồn. |
| D-05 | Social chia sẻ Course Pack đã cá nhân hoá, không chia sẻ từng ảnh. |
<<<<<<< Updated upstream
| D-06 | Người học tự chọn một AI provider: Anthropic (Claude), OpenAI, OpenAI-compatible (base URL tuỳ chỉnh) hoặc Google Gemini; có provider hệ thống mặc định khi chưa cấu hình. |
| D-07 | Server Linux self-host; client Expo development/production build. MVP chỉ iPhone; Android là Post-MVP. |
| D-08 | Mỗi lần đọc hàng đợi tối đa 10 thẻ; heatmap phân biệt ngày còn việc và ngày đã hoàn tất. |
| D-09 | OCR Capture chỉ chạy on-device bằng Apple Vision; server chỉ nhận OCR text, không nhận ảnh Capture trong MVP. |
| D-10 | Không tự xác nhận slide: người học luôn chọn một slide hoặc `NONE`. |
| D-11 | Không đăng nhập OAuth tài khoản ChatGPT/OpenAI cho từng người. Nhu cầu “dùng chung một tài khoản OpenAI” được đáp ứng bằng provider hệ thống: server giữ một API key OpenAI trong env, mọi người dùng chưa cấu hình BYOK đi qua key này, giới hạn bằng quota/concurrency theo người dùng. |
=======
| D-06 | Hỗ trợ OpenAI-compatible, Anthropic native và Google native khi cần. |
| D-07 | Server Linux self-host; client Expo development/production build cho iOS và Android. |
| D-08 | Mỗi lần đọc hàng đợi tối đa 10 thẻ; heatmap phân biệt ngày còn việc và ngày đã hoàn tất. |
>>>>>>> Stashed changes

### 2.2 Mặc định thiết kế, còn cần nghiệm thu

| ID | Mặc định |
|---|---|
| P-01 | Người học hoặc quản trị nạp PDF/PPTX vào Tuần; pilot có thể seed bằng script. |
<<<<<<< Updated upstream
| P-02 | Ảnh gốc và ảnh Capture chỉ ở thiết bị. Chỉ OCR text và slide text được gửi lên server và tới LLM; ghi chú người dùng không gửi tới LLM trong MVP. |
| P-03 | Thẻ AI là `DRAFT`; chỉ `ACCEPTED` vào lịch ôn. Tự duyệt là Post-MVP. |
| P-04 | Course Pack không chứa slide gốc, ảnh chụp hoặc khoá AI. |
| P-05 | API key được mã hoá phía server, write-only, client chỉ thấy `last4`. |
| P-06 | Bốn adapter mỏng sau `LlmPort` (Anthropic, OpenAI, OpenAI-compatible, Gemini) dùng chung prompt và JSON schema; mỗi người học một cấu hình, không fallback chain trong MVP. |
| P-07 | Ngày còn bất kỳ Capture/Card chưa review là vàng; chỉ xanh khi tất cả đã review. |
| P-08 | Khớp trong Tuần đã chọn; trả tối đa 4 ứng viên (1 đề xuất chính + 3 lựa chọn). Mở rộng Tuần kề là Post-MVP. |

Các giá trị giới hạn và ngưỡng là cấu hình ban đầu, phải được hiệu chỉnh bằng spike. Ngưỡng matching hiện tại (`server/src/slides/slides.service.ts`): `HIGH` khi score ≥ 0,75; `MEDIUM` khi ≥ 0,40; còn lại `LOW`; OCR text dưới 15 ký tự trả `LOW` không có ứng viên. `confidence` chỉ để hiển thị, không dùng để tự gắn.
=======
| P-02 | Ảnh gốc ở thiết bị. Bản dẫn xuất nén được gửi tới OCR self-host sau consent; chỉ OCR text/slide text được gửi tới LLM mặc định. |
| P-03 | Thẻ AI là `DRAFT`; chỉ `ACCEPTED` vào lịch ôn, trừ khi bật tự duyệt. |
| P-04 | Course Pack không chứa slide gốc, ảnh chụp hoặc khoá AI. |
| P-05 | API key được mã hoá phía server, write-only, client chỉ thấy `last4`. |
| P-06 | Adapter nền là OpenAI-compatible; Anthropic dùng adapter native; Google native chỉ thêm khi cần. |
| P-07 | Ngày còn bất kỳ Capture/Card chưa review là vàng; chỉ xanh khi tất cả đã review. |
| P-08 | Khớp trong Tuần hiện tại; điểm thấp có thể mở rộng Tuần kề; không chắc thì hiện ba gợi ý. |

Các giá trị giới hạn và ngưỡng là cấu hình ban đầu, phải được hiệu chỉnh bằng spike.
>>>>>>> Stashed changes

## 3. Tác nhân và giai đoạn

| ID | Tác nhân | Trách nhiệm |
|---|---|---|
| A1 | Người học | Khoá học, slide, capture, thẻ, ôn, AI provider, Course Pack |
| A2 | Thành viên nhóm | Xem trước và nhập Course Pack |
| A3 | Chủ nhóm | Quản lý nhóm và gỡ pack khỏi nhóm |
| A4 | Quản trị | Vận hành, seed pilot, báo cáo, provider hệ thống |
| A5 | Hệ điều hành | Camera, file, notification, widget hậu v2 |
| A6 | Nhà cung cấp AI | Xử lý yêu cầu LLM bên ngoài |

| Phase | Phạm vi |
|---|---|
| S | Spike OCR, matching và sinh thẻ trên dữ liệu cố định |
| 1 | Course/Week, Deck/Slide, Capture theo ngữ cảnh, matching và chọn tay |
<<<<<<< Updated upstream
| 2 | AI provider (một cấu hình/người), Cards, duyệt và ôn |
| 3 (Post-MVP) | Course Pack trong Group, Highlights, StudyNote |
| 4 | Pilot, KPI, NFR và vận hành |
| Sau | Widget mới, Share Extension, OCR server (fallback Capture và trang PDF scan), migration Photo v1, Android, embeddings, multi-device sync đầy đủ |
=======
| 2 | AI providers, Highlights, Cards, StudyNote, duyệt và ôn |
| 3 | Course Pack trong Group |
| 4 | Pilot, KPI, NFR và vận hành |
| Sau | Widget mới, OCR on-device, embeddings, multi-device sync đầy đủ |
>>>>>>> Stashed changes

## 4. Yêu cầu chức năng chuẩn

| ID | Yêu cầu | Tiêu chí cốt lõi |
|---|---|---|
| FR-01 | Quản lý Course và Week | Camera mặc định Week hiện tại theo `startDate`. |
| FR-02 | Nạp PDF/PPTX | Tối đa đề xuất 50 MB/200 trang; mỗi trang có image, thumbnail và text; Deck đạt `READY`. |
| FR-03 | Duyệt slide | Chủ Course xem lưới, phóng to và xem text. |
<<<<<<< Updated upstream
| FR-04 | Capture theo ngữ cảnh | Ảnh gốc lưu app-private; OCR bằng Apple Vision; server chỉ nhận metadata và OCR text. |
| FR-05 | Marks/ghi chú (Post-MVP) | Vùng chuẩn hoá `[0,1]` và ghi chú một dòng là tuỳ chọn. |
| FR-06 | Khớp slide | Trả tối đa 4 ứng viên kèm score; người học bắt buộc chọn một slide hoặc `NONE`; không tự gắn. Gate đo top-1 và top-3. |
| FR-07 | Highlight (Post-MVP) | Sinh `SLIDE_EMPHASIS`, `ADDED_CONTENT`, `USER_NOTE` kèm lý do và importance. |
| FR-08 | Card | 1–3 card `front/back/sourceQuote` mỗi Capture; quote không nằm trong nguồn thì `SUSPECT`; loại trùng trong Week. StudyNote và CLOZE là Post-MVP. |
| FR-09 | Duyệt Card | Chấp nhận, sửa, loại, thêm tay; chỉ `ACCEPTED` được lên lịch. |
| FR-10 | AI provider | Một cấu hình mỗi người học: type (`ANTHROPIC`, `OPENAI`, `OPENAI_COMPATIBLE`, `GEMINI`), model, baseUrl (chỉ `OPENAI_COMPATIBLE`), key write-only; nút kiểm tra kết nối. |
| FR-11 | Probe (rút gọn) | MVP chỉ kiểm tra gọi được và trả JSON hợp lệ; ma trận capabilities là Post-MVP. |
| FR-12 | Fallback (Post-MVP) | Chuyển provider khi quota, 429, 5xx, timeout hoặc schema invalid; không chuyển 401/403. |
| FR-13 | Quota/usage | Ghi token/request/provider; concurrency đề xuất 2/người; vượt mức trả job `FAILED` với error code `AI_QUOTA_EXCEEDED`. |
=======
| FR-04 | Capture theo ngữ cảnh | Ảnh gốc lưu app-private; server nhận metadata và bản dẫn xuất khi được đồng ý. |
| FR-05 | Marks/ghi chú | Vùng chuẩn hoá `[0,1]` và ghi chú một dòng là tuỳ chọn. |
| FR-06 | Khớp slide | Điểm cao tự gắn; trung bình trả top 3; thấp cho chọn tay hoặc `NONE`. |
| FR-07 | Highlight | Sinh `SLIDE_EMPHASIS`, `ADDED_CONTENT`, `USER_NOTE` kèm lý do và importance. |
| FR-08 | Card và StudyNote | QA/CLOZE có quote; không kiểm chứng được thì `SUSPECT`. |
| FR-09 | Duyệt Card | Chấp nhận, sửa, loại, thêm tay; chỉ `ACCEPTED` được lên lịch. |
| FR-10 | AI provider | CRUD label/type/baseUrl/model/key; key không đọc lại. |
| FR-11 | Probe | Kiểm tra text, vision và structured JSON; lưu capabilities. |
| FR-12 | Fallback | Chuyển provider khi quota, 429, 5xx, timeout hoặc schema invalid; không chuyển 401/403. |
| FR-13 | Quota/usage | Ghi token/request/provider; concurrency đề xuất 2/người; vượt mức thành `BLOCKED_QUOTA`. |
>>>>>>> Stashed changes
| FR-14 | Lịch ôn | Mặc định 1/3/7/14; Nhớ tăng bậc, Quên về đầu, Mơ hồ giữ bậc theo quy tắc hiện tại. |
| FR-15 | Phiên ôn | Confidence 1–5, chờ tối thiểu 3 giây, xem nguồn, tự đánh giá; đọc tối đa 10 thẻ/lần. |
| FR-16 | Nhắc cục bộ | Đặt trước tối đa 7 notification và làm mới theo sự kiện. |
| FR-17 | Heatmap | Vàng nếu còn việc; xanh khi tất cả Capture/Card của ngày đã review; có accessible label. |
<<<<<<< Updated upstream
| FR-18 | Publish Course Pack (Post-MVP) | Snapshot bất biến theo version; không chứa media gốc/key. |
| FR-19 | Import Course Pack (Post-MVP) | Fork độc lập; card về bậc đầu; map slide bằng file/text fingerprint. |
| FR-20 | Report/remove Pack (Post-MVP) | Gỡ khỏi feed; bản đã import vẫn tồn tại. |
| FR-21 | Migration v1 (Post-MVP) | Mỗi ảnh cũ thành Card `PHOTO`, giữ lịch sử và đưa vào Course “Chưa phân loại”. |
=======
| FR-18 | Publish Course Pack | Snapshot bất biến theo version; không chứa media gốc/key. |
| FR-19 | Import Course Pack | Fork độc lập; card về bậc đầu; map slide bằng file/text fingerprint. |
| FR-20 | Report/remove Pack | Gỡ khỏi feed; bản đã import vẫn tồn tại. |
| FR-21 | Migration v1 | Mỗi ảnh cũ thành Card `PHOTO`, giữ lịch sử và đưa vào Course “Chưa phân loại”. |
>>>>>>> Stashed changes
| FR-22 | Xoá dữ liệu | Cascade DB/object/key; xoá tài khoản yêu cầu mật khẩu. |

## 5. Kiến trúc đích

```mermaid
flowchart LR
  subgraph App[Expo app]
    UI[UI]
    DB[(SQLite cache, reviews, outbox)]
    FS[Original photos]
    NT[Local notifications]
  end
  subgraph Host[Self-hosted Linux]
    C[Caddy]
    API[NestJS API]
    R[(Redis/BullMQ)]
    PG[(PostgreSQL)]
    S3[(MinIO)]
    WI[Ingest worker]
<<<<<<< Updated upstream
    WA[Card AI worker]
  end
  subgraph Providers[External AI]
    OC[OpenAI / OpenAI-compatible]
    AN[Anthropic]
    GO[Google Gemini]
=======
    WM[OCR/match worker]
    WA[AI worker]
  end
  subgraph Providers[External AI]
    OC[OpenAI-compatible]
    AN[Anthropic]
    GO[Google optional]
>>>>>>> Stashed changes
  end
  UI --> DB
  UI --> FS
  UI --> NT
  UI -->|HTTPS| C --> API
  API --> PG
  API --> S3
  API --> R
  R --> WI
<<<<<<< Updated upstream
  R --> WA
  WI --> S3
=======
  R --> WM
  R --> WA
  WI --> S3
  WM --> PG
>>>>>>> Stashed changes
  WA --> OC
  WA --> AN
  WA --> GO
```

### 5.1 Nguồn chân lý và đồng bộ

- Server là nguồn chân lý cho Course, Week, Deck, Slide, Capture metadata, Highlight, Card và StudyNote.
- Client giữ cache để ôn offline, ảnh gốc và outbox.
- Review là event append-only được tạo trên thiết bị và đồng bộ lên server; server là kho hợp nhất cho multi-device, không ghi đè lịch sử.
- `localPhotoRef` chỉ tồn tại trong SQLite client, không thuộc server `Capture`.
- Xung đột nội dung Card dùng `updatedAt` trong giai đoạn đơn giản; Review luôn append-only và có idempotency key.

### 5.2 Job taxonomy

Dùng `ProcessingJob`, không gọi mọi tác vụ là `AiJob`:

<<<<<<< Updated upstream
- Kind (khớp Prisma `ProcessingJobKind`): `DECK_INGEST`, `CAPTURE_OCR` (dự phòng, không dùng trong MVP vì OCR on-device), `SLIDE_MATCH`, `CARD_GENERATION`.
- Trạng thái (khớp Prisma `ProcessingJobStatus`): `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED`. Hết quota là `FAILED` với `errorCode` `AI_QUOTA_EXCEEDED`.
- Chỉ đánh `FAILED` ở lần thử cuối; job `RUNNING` quá hạn được reconcile khi worker khởi động.
=======
- `DECK_INGEST`, `CAPTURE_OCR`, `SLIDE_MATCH`, `ANALYZE`, `STUDY_NOTE`, `PROVIDER_PROBE`.
- Trạng thái: `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `BLOCKED_QUOTA`.
>>>>>>> Stashed changes
- Retry tối đa đề xuất 3 lần với exponential backoff; mọi job có idempotency key.
- `AiUsage` chỉ gắn với lần gọi LLM, không gắn bắt buộc với ingest/OCR.

## 6. Mô hình dữ liệu logic

| Entity | Trường chính |
|---|---|
| Course | `id`, `ownerId`, `title`, `code`, `archivedAt`, timestamps |
| Week | `id`, `courseId`, `index`, `title`, `startDate`, timestamps |
| Deck | `id`, `weekId`, `fileName`, `fileHash`, `status`, `pageCount`, timestamps |
| Slide | `id`, `deckId`, `index`, `text`, `textHash`, `imageKey`, `thumbKey` |
<<<<<<< Updated upstream
| Capture | `id`, `ownerId`, `weekId`, `takenAt`, `ocrText`, `slideId`, `matchScore`, `matchStatus` (`PENDING`, `SUGGESTED`, `CONFIRMED`, `NONE`), `note` |
| CaptureLocal | client-only: `captureId`, `localPhotoRef`, `uploadState` |
| Highlight (Post-MVP) | `id`, `captureId`, `slideId`, `kind`, `content`, `rationale`, `importance` |
| Card | `id`, `ownerId`, `weekId`, `kind`, `front`, `back`, `sourceQuote`, `slideId`, `highlightId`, `state` (`DRAFT`, `ACCEPTED`, `REJECTED`), `flag` (`OK`, `SUSPECT`), `createdBy` |
| CardReview | `id`, `cardId`, `deviceEventId`, `reviewedAt`, `confidence`, `grade`, `stepBefore`, `stepAfter` |
| StudyNote (Post-MVP) | `id`, `weekId`, `markdown`, `version`, `generatedAt` |
| AiProviderConfig | `ownerId` (unique), `type`, `baseUrl`, `model`, `keyCipher`, `keyLast4`, `verifiedAt` |
| ProcessingJob | `id`, `ownerId`, `kind`, `refId`, `status`, `attempts`, `errorCode`, prompt/schema versions, timestamps |
| AiUsage | `id`, `jobId`, `providerId`, tokens, nullable `costEstimate`, `pricingVersion` |
| CoursePack (Post-MVP) | `id`, `ownerId`, `courseId`, `version`, `title`, `manifest`, timestamps, `removedAt` |
| CoursePackGroup (Post-MVP) | `coursePackId`, `groupId`, timestamps |
=======
| Capture | `id`, `ownerId`, `weekId`, `takenAt`, `ocrText`, `slideId`, `matchScore`, `matchStatus`, `marks`, `note`, `status` |
| CaptureLocal | client-only: `captureId`, `localPhotoRef`, `uploadState` |
| Highlight | `id`, `captureId`, `slideId`, `kind`, `content`, `rationale`, `importance` |
| Card | `id`, `ownerId`, `weekId`, `kind`, `front`, `back`, `sourceQuote`, `slideId`, `highlightId`, `state`, `flag`, `createdBy` |
| CardReview | `id`, `cardId`, `deviceEventId`, `reviewedAt`, `confidence`, `grade`, `stepBefore`, `stepAfter` |
| StudyNote | `id`, `weekId`, `markdown`, `version`, `generatedAt` |
| AiProvider | `id`, `ownerId`, `label`, `type`, `baseUrl`, `model`, `keyCipher`, `keyLast4`, `capabilities`, `priority`, `enabled` |
| ProcessingJob | `id`, `ownerId`, `kind`, `refId`, `status`, `attempts`, `errorCode`, prompt/schema versions, timestamps |
| AiUsage | `id`, `jobId`, `providerId`, tokens, nullable `costEstimate`, `pricingVersion` |
| CoursePack | `id`, `ownerId`, `courseId`, `version`, `title`, `manifest`, timestamps, `removedAt` |
| CoursePackGroup | `coursePackId`, `groupId`, timestamps |
>>>>>>> Stashed changes

`fileHash` nhận diện cùng file/deck; `textHash` nhận diện một slide sau chuẩn hoá. Khi hash không khớp, import có thể fallback sang fuzzy matching.

## 7. Xử lý slide, Capture và AI

### 7.1 Deck ingest

1. Upload object private và tạo Deck `UPLOADED`.
2. Worker đổi PPTX sang PDF bằng LibreOffice headless.
<<<<<<< Updated upstream
3. Poppler tách trang, lấy text; trang không có text được đánh dấu (OCR server cho trang scan là Post-MVP).
=======
3. Poppler tách trang, lấy text; trang không có text chạy OCR.
>>>>>>> Stashed changes
4. Sinh page image/thumbnail, `fileHash` và `textHash`.
5. Hoàn tất `READY`; file lỗi, có mật khẩu hoặc vượt giới hạn thành `FAILED` có error code.

### 7.2 Capture pipeline

<<<<<<< Updated upstream
1. Client lưu ảnh gốc private và local outbox; Capture luôn có Course/Week.
2. Apple Vision (`VNRecognizeTextRequest`) chạy on-device, trả text và confidence. OCR lỗi hoặc rỗng thì Capture vẫn được lưu; người học chọn slide tay hoặc `NONE`.
3. Client gửi metadata và OCR text với idempotency key; không gửi ảnh.
4. Matching so OCR text với slide `READY` trong Week, dùng token cosine + coverage + bigram; trả tối đa 4 ứng viên. Deck chưa `READY` thì Capture ở `PENDING` và được match lại khi ingest xong.
5. Sau khi người học xác nhận slide hoặc `NONE`, Card AI worker gửi OCR text và slide text (nếu có) tới provider của người học.
=======
1. Client lưu ảnh gốc private và local outbox.
2. Sau consent, client tạo bản dẫn xuất nén, strip metadata và upload với idempotency key.
3. OCR self-host chạy trên bản dẫn xuất; object tạm bị xoá theo retention.
4. Matching so OCR text với slide trong Week, dùng token cosine + fuzzy coverage; có top 3 và `NONE`.
5. Sau khi match được xác nhận, AI worker gửi mặc định chỉ OCR/slide text cùng marks/note tới provider.
>>>>>>> Stashed changes
6. Structured output được validate bằng schema có version; quote được kiểm chứng và card trùng bị loại.
7. Highlight/Card `DRAFT` được lưu; người học duyệt trước khi Card vào lịch.

## 8. Lớp AI và bảo mật

Giao diện nội bộ tối thiểu:

```ts
export interface LlmPort {
  generate(request: LlmRequest): Promise<LlmResult>;
  probe(): Promise<Capabilities>;
}
```

Yêu cầu bắt buộc:

<<<<<<< Updated upstream
- Bốn adapter sau `LlmPort`: Anthropic, OpenAI, OpenAI-compatible, Google Gemini.
- Structured schema được validate; fallback parser chỉ là phương án cho model thiếu JSON mode.
- AES-256-GCM với master key từ secret store/env; không log plaintext key.
- Custom `baseUrl` chỉ cho type `OPENAI_COMPATIBLE`: HTTPS, public host, DNS/IP validation, chặn private/loopback/link-local/cloud metadata, pin IP đã kiểm tra, giới hạn response/timeout và không redirect sang host khác.
- Endpoint nội bộ như Ollama/9Router chỉ từ admin allowlist và provider hệ thống; điện thoại không gọi `localhost` của server/người dùng.
- Consent chỉ rõ dữ liệu gửi đi (OCR text, slide text) và provider; MVP không gửi ảnh.
=======
- OpenAI-compatible adapter và Anthropic native adapter đứng sau `LlmPort`.
- Structured schema được validate; fallback parser chỉ là phương án cho model thiếu JSON mode.
- AES-256-GCM với master key từ secret store/env; không log plaintext key.
- Custom `baseUrl` mặc định tắt. Khi bật: HTTPS, public host, DNS/IP validation, chặn private/loopback/link-local/cloud metadata, pin IP đã kiểm tra, giới hạn response/timeout và không redirect sang host khác.
- Endpoint nội bộ như Ollama/9Router chỉ từ admin allowlist và provider hệ thống; điện thoại không gọi `localhost` của server/người dùng.
- Consent chỉ rõ dữ liệu, provider và việc có gửi ảnh hay không.
>>>>>>> Stashed changes
- `costEstimate` nullable và gắn pricing snapshot/version.

## 9. API mục tiêu

Giữ Auth, Group, Invite, Report, Admin, Health, response envelope và trace ID hiện có. Bổ sung:

<<<<<<< Updated upstream
- `POST/GET /courses`, `GET/DELETE /courses/{id}` (Week sinh tự động khi tạo Course)
- `POST /weeks/{id}/decks`, `GET /decks/{id}`, `GET /slides/{id}/image`
- `POST /weeks/{id}/captures`, `GET /weeks/{id}/captures`, `GET /captures/{id}`, `POST /captures/{id}/confirm`
- `GET /weeks/{id}/cards`, `PATCH /cards/{id}`, `POST /captures/{id}/cards/generate`
- `POST /reviews/sync`, `GET /cards/due?limit=10`
- `GET /jobs/{id}`, `POST /jobs/{id}/cancel`
- `GET/PUT/DELETE /me/ai-provider`, `POST /me/ai-provider/test`
- Post-MVP: `GET /ai/usage`, `POST /packs`, `GET /groups/{id}/packs`, `GET /packs/{id}`, `POST /packs/{id}/import`, `DELETE /packs/{id}`
=======
- `POST/GET /courses`, `POST /courses/{id}/weeks`
- `POST /weeks/{id}/decks`, `GET /decks/{id}`, `GET /slides/{id}/image`
- `POST /weeks/{id}/captures`, `GET /captures/{id}`, `POST /captures/{id}/match`, `PATCH /captures/{id}/marks`
- `GET /weeks/{id}/cards`, `PATCH /cards/{id}`, `POST /weeks/{id}/cards/generate`
- `POST /reviews/sync`, `GET /cards/due?limit=10`
- `GET /jobs/{id}`, `POST /jobs/{id}/cancel`
- CRUD `/ai/providers`, `POST /ai/providers/{id}/probe`, `GET /ai/usage`
- `POST /packs`, `GET /groups/{id}/packs`, `GET /packs/{id}`, `POST /packs/{id}/import`, `DELETE /packs/{id}`
>>>>>>> Stashed changes
- sync pull/push theo cursor nếu client không dùng trực tiếp các endpoint miền.

Hợp đồng chi tiết phải được cập nhật trong `contracts/openapi.yaml` trước khi triển khai từng phase.

## 10. NFR và quality gate

| Nhóm | Mục tiêu ban đầu |
|---|---|
| Hiệu năng | PDF 30 trang <2 phút; match <5 giây; sinh thẻ/capture <30 giây tuỳ provider; mở queue local <1 giây |
| Đồng thời | 10 người dùng; tối đa 2 AI job đồng thời/người |
| Bảo mật | Ownership toàn miền; encrypted keys; SSRF defense; HTTPS; rate limit; log không chứa key/ảnh/OCR text |
| Tin cậy | Worker restart-safe; idempotent; backup PostgreSQL + MinIO; có restore drill |
<<<<<<< Updated upstream
| Quyền riêng tư | Explicit consent, text-only (ảnh Capture không rời thiết bị), cascade deletion DB + MinIO được kiểm thử |
=======
| Quyền riêng tư | Explicit consent, text-only mặc định, retention và cascade deletion được kiểm thử |
>>>>>>> Stashed changes
| Bản quyền | Course Pack không chứa slide/ảnh gốc |
| Chất lượng AI | Dataset cố định và regression khi đổi OCR, prompt, schema hoặc model |
| Khả dụng | Dynamic type, labels, focus/touch target; không chỉ dựa vào màu |
| Bảo trì | Prompt/schema versioned; thresholds tập trung; OpenAPI và traceability trong CI |

<<<<<<< Updated upstream
Mục tiêu chất lượng (đo và báo cáo trên dataset cố định khoảng 20–30 cặp ảnh/slide và 30 card, chấm theo rubric ghi trong `trace.md`):
=======
Cổng sau spike đề xuất:
>>>>>>> Stashed changes

- top-1 matching ≥85%; top-3 ≥95%;
- card được chấp nhận hoặc chỉ sửa nhẹ ≥60%;
- card sai kiến thức trong mẫu thủ công ≤5%.

<<<<<<< Updated upstream
Đây là mục tiêu để báo cáo, không phải cổng chặn phát triển. Không đạt thì ghi nguyên nhân và hướng hiệu chỉnh OCR, matching hoặc prompt/model.
=======
Không đạt gate thì hiệu chỉnh OCR, matching, prompt/model trước khi mở rộng UI phase 1–2.
>>>>>>> Stashed changes

## 11. Câu hỏi còn mở

| ID | Cần chốt |
|---|---|
| Q1 | Nguồn slide chính thức trong pilot: người học, quản trị hay nhà trường? |
| Q2 | Xác nhận quy tắc heatmap ngày hỗn hợp theo P-07. |
| Q3 | Khoảng chờ chính xác của `MƠ_HỒ`; mặc định giữ hành vi v1 cho tới khi có quyết định khác. |
<<<<<<< Updated upstream
| Q4 | Đã chốt 31/10/2026: người học chọn provider và dùng API key riêng (BYOK); có provider hệ thống mặc định. |
=======
| Q4 | Pilot dùng API key riêng hay provider mặc định của hệ thống? |
>>>>>>> Stashed changes

Các câu hỏi này không chặn spike; chúng phải được chốt trước phase liên quan.
