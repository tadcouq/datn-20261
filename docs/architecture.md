# StudySnap v2 — kiến trúc

Tài liệu kiến trúc, quyết định sản phẩm và truy vết yêu cầu (đồng bộ code đến Đợt 21, 05/12/2026; tổng quan sản phẩm cho người đọc ngoài: [product-brief](product-brief.md)). Trạng thái nghiệm thu, số test và lỗi đã biết: [status](status.md). Chạy local: [development](development.md). Vận hành server: [deployment](deployment.md). API: `contracts/openapi.yaml` (v0.3.0, nguồn chân lý). Lịch sử và quyết định từng đợt: [status](status.md#lịch-sử-theo-đợt).

## 1. Tổng quan

StudySnap v2 biến ảnh chụp tại lớp và slide đã nạp thành điểm nhấn, thẻ ôn có nguồn dẫn, rồi đưa các thẻ người học đã chấp nhận vào lịch ôn ngắt quãng. Ngoài ra có gia sư AI dạy theo tài liệu của Tuần.

Luồng chính:

> Khoá học → Tuần → nạp slide → chụp theo ngữ cảnh → OCR on-device và khớp slide → sinh thẻ → duyệt → ôn.

Ngoài phạm vi: AI chạy hoàn toàn trên thiết bị cho mọi tác vụ, mua hộ gói AI, chợ khoá học công khai, chấm điểm tự động, chat và bình luận. Android, Course Pack, Highlight/StudyNote, fallback chain giữa provider, migration Photo v1 là Post-MVP.

### 1.1 Thành phần

| Thành phần | Công nghệ | Vai trò |
|---|---|---|
| Server | NestJS + Prisma/PostgreSQL | API, auth, ownership, AI, gia sư; nguồn chân lý của Course/Week/Deck/Slide/Capture/Card |
| Hàng đợi | Redis + BullMQ | `ProcessingJob`: ingest deck, khớp slide, sinh thẻ; worker riêng (`server/src/worker.ts`) |
| Object store | MinIO | Deck gốc, ảnh trang, thumbnail (private); app tải ảnh qua `GET /v1/media` (liên kết ký HMAC trên địa chỉ máy chủ app đang gọi) |
| Ingest | LibreOffice headless + Poppler + Sharp | PPTX → PDF → trang, text, ảnh |
| Client | Expo / React Native, iPhone-first | UI, SQLite cache, outbox, ảnh gốc app-private, Apple Vision OCR, nhắc cục bộ |
| `/admin` | Web tĩnh, không build, phục vụ bởi server | Tổng quan (quyền thành viên, chi phí gia sư), Người dùng, Gia sư AI (runtime), Phiên gia sư (đồ thị lộ trình), Nhật ký, Dữ liệu (quản lý DB) |
| Widget | iOS (`expo-widgets`) | Đếm thẻ và ảnh v1 đến hạn, mở Ôn tập |
| Triển khai | Caddy (HTTPS) trước API | Xem [deployment](deployment.md) |

```mermaid
flowchart LR
  subgraph App[Expo app]
    UI[UI] --> DB[(SQLite cache, reviews, outbox)]
    UI --> FS[Original photos]
    UI --> NT[Local notifications]
  end
  subgraph Host[Self-hosted Linux]
    C[Caddy] --> API[NestJS API]
    API --> PG[(PostgreSQL)]
    API --> S3[(MinIO)]
    API --> R[(Redis/BullMQ)]
    R --> WI[Ingest worker]
    R --> WA[Card AI worker]
    API --> CLI[Claude / Codex CLI]
  end
  UI -->|HTTPS| C
  WA --> EXT[Anthropic / OpenAI / Gemini / DeepSeek / compatible]
```

### 1.2 Quyết định sản phẩm đã chốt

| ID | Quyết định |
|---|---|
| D-01 | Giữ thao tác chụp ảnh tại giảng đường. |
| D-02 | Slide tổ chức theo Khoá học và Tuần. |
| D-03 | AI là lõi: OCR, khớp slide, sinh thẻ. |
| D-04 | Thẻ tập trung vào nội dung quan trọng, có trích đoạn nguồn. |
| D-06 | Người học tự chọn một AI provider (BYOK); có provider hệ thống mặc định khi chưa cấu hình. |
| D-07 | Server Linux self-host; client Expo. MVP chỉ iPhone. |
| D-08 | Mỗi lần ôn đọc tối đa 10 thẻ; heatmap phân biệt ngày còn việc và đã hoàn tất. |
| D-09 | OCR Capture mặc định chạy on-device bằng Apple Vision. Từ 17/11/2026 người học có thể chọn "Claude Agent (server)" (từ Đợt 18: Cài đặt → AI → "Đọc chữ trong ảnh"; chỉ cần máy chủ mở Claude Agent cho thành viên, không cần bật gia sư): ảnh gửi tới `POST /captures/ocr`, một lượt Claude CLI (model `haiku`, không tool) đọc chữ, ảnh chỉ nằm trong bộ nhớ và không được lưu. Capture vẫn chỉ nhận OCR text (`ocrSource` `APPLE_VISION`, `CLAUDE_CLI` hoặc `NONE`). |
| D-10 | Không tự gắn slide: người học luôn chọn một slide hoặc `NONE`. |
| D-11 | Không đăng nhập OAuth ChatGPT/OpenAI cho từng người; dùng chung một tài khoản bằng provider hệ thống (API key OpenAI trong env, giới hạn theo người dùng). |
| D-12 | `APPLE_ON_DEVICE` (Apple Intelligence, iOS 26+): không key, chữ không rời iPhone; máy không hỗ trợ thấy lựa chọn bị khoá kèm lý do. iPhone tự sinh thẻ rồi gửi nháp lên server; server vẫn kiểm trích dẫn và khử trùng. |
| D-13 | `APPLE_PCC` (Private Cloud Compute, iOS 27+, Xcode 27): chữ slide/OCR gửi tới PCC của Apple, không tới server StudySnap; nguồn cắt ~16.000 ký tự; cần Small Business Program và managed entitlement của Apple, chưa có thì bị khoá kèm lý do; hạn mức ngày `APPLE_PCC_QUOTA`. |
| D-14 | `DEEPSEEK` (BYOK, `https://api.deepseek.com`, JSON mode, tắt thinking, model mặc định `deepseek-flash`); dữ liệu đi tới máy chủ DeepSeek (Trung Quốc), màn cài đặt ghi rõ. |
| D-15 | (Đợt 11) Gia sư nhớ người học theo môn: mỗi `finish` ghi `TutorSession.assessment` (mức hiểu 1–5, điểm mạnh, điểm yếu, điểm cũ nhớ/quên). Phiên mới nhận "Hồ sơ người học" (5 phiên gần nhất của môn, % lộ trình, thẻ ôn 30 ngày, thẻ hay quên), đánh dấu là dữ liệu, và mở đầu bằng 2–3 câu ôn điểm yếu cũ. Người học bấm kết thúc thì gia sư vẫn được yêu cầu đánh giá trước khi đóng. |
| D-16 | (Đợt 11) Môn FULL sắp xếp theo tuần (có ngày) hoặc theo bài/chương (`Course.organization = CHAPTER`, không ngày, người học tự thêm/đổi tên/sắp xếp/xoá chương rỗng). Chương dùng lại bảng `weeks` và khoá `weekId`; môn cũ chuyển được sang chương. |

Mặc định thiết kế (P-xx): ảnh gốc và ảnh Capture chỉ ở thiết bị; chỉ OCR text và slide text tới server và LLM, ghi chú người dùng không gửi tới LLM (P-02). Thẻ AI là `DRAFT`, chỉ `ACCEPTED` vào lịch ôn (P-03); từ Đợt 13 thẻ `ACCEPTED` bỏ được bằng `REJECT` (giữ lịch sử ôn), và tiến độ ôn thẻ đọc từ `card_review_log` trên máy. Từ Đợt 14 thẻ còn đến từ gia sư (`DRAFT`, viết lúc `finish`), từ một slide (provider phía server) hoặc do người học tự viết (`ACCEPTED`, `generator: MANUAL`); từ Đợt 15 lịch thẻ giãn quá bước cuối (nhân đôi, tối đa 365 ngày) và môn có `examDate`. Key mã hoá phía server, write-only, client chỉ thấy `last4` (P-05). Mỗi người một cấu hình provider, không fallback chain (P-06). Ngày còn bất kỳ Capture/Card chưa review là vàng, chỉ xanh khi tất cả đã review (P-07). Khớp trong Tuần đã chọn, tối đa 4 ứng viên (P-08). Câu hỏi còn mở: Q1 nguồn slide chính thức của pilot, Q2 xác nhận quy tắc heatmap P-07, Q3 khoảng chờ của `MƠ_HỒ` (giữ hành vi v1).

### 1.3 Đợt 8 — phạm vi theo server

Nhóm, mã mời, chia sẻ ảnh Photo v1 và báo cáo vi phạm đã gỡ. Thay bằng: chia sẻ môn học trong server (chỉ đọc, `/shared/*`, công tắc `courseSharing` của host và cờ `sharedWithServer` từng môn), gia sư do host mở, và loại môn học `CourseMode` = `TUTOR_FREE` (không tài liệu, gia sư dạy theo mục tiêu), `PHOTO_NOTES`, `FULL`. Màn chụp (`captures/new`) chỉ nhận môn `FULL`/`PHOTO_NOTES`.

## 2. Mô hình dữ liệu và luồng chính

### 2.1 Nguồn chân lý và đồng bộ

- Server là nguồn chân lý cho Course, Week, Deck, Slide, Capture metadata, Card.
- Client giữ cache SQLite để ôn offline, ảnh gốc và outbox (`capture_jobs`, outbox xác nhận slide, `card_review_outbox`).
- Review là event append-only tạo trên thiết bị, đồng bộ lên server, idempotent theo `deviceEventId`; server hợp nhất cho nhiều thiết bị, không ghi đè lịch sử.
- `localPhotoRef` chỉ tồn tại trong SQLite client, không thuộc `Capture` của server.
- Xung đột nội dung Card dùng `updatedAt`.

### 2.2 Thực thể chính (`server/prisma/schema.prisma`)

| Entity | Trường chính |
|---|---|
| Course | `ownerId`, `title`, `code`, `mode` (`CourseMode`), `sharedWithServer`, `archivedAt` |
| Week | `courseId`, `index`, `title`, `startDate`; sinh tự động khi tạo Course; Tuần hiện tại theo `Asia/Ho_Chi_Minh` |
| Deck | `weekId`, `fileName`, `fileHash`, `status` (`UPLOADED` … `READY`/`FAILED`), `pageCount` |
| Slide | `deckId`, `index`, `text`, `textHash`, `imageKey`, `thumbKey` |
| Capture | `weekId`, `takenAt`, `ocrText`, `slideId`, `matchScore`, `matchStatus` (`PENDING`, `SUGGESTED`, `CONFIRMED`, `NONE`), `note` |
| Card | `weekId`, `front`, `back`, `sourceQuote`, `slideId`, `state` (`DRAFT`, `ACCEPTED`, `REJECTED`), `flag` (`OK`, `SUSPECT`), `generator`, `promptVersion` |
| CardReview | `cardId`, `deviceEventId`, `reviewedAt`, `confidence`, `grade`, `stepBefore`, `stepAfter` |
| UserAiProvider | `ownerId` (unique), `type`, `baseUrl`, `model`, key ciphertext/iv/tag, `last4` |
| ProcessingJob | `kind` (`DECK_INGEST`, `CAPTURE_OCR` dự phòng, `SLIDE_MATCH`, `CARD_GENERATION`), `status` (`QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED`), `attempts`, `errorCode` |
| ServerSetting | một dòng: `tutorForMembers`, `courseSharing`, `tutorRuntime` |
| TutorSession / TutorEvent / TutorPlanNode | xem mục 3 |

Chưa có: Highlight, StudyNote, AiUsage, CoursePack (Post-MVP). `fileHash` nhận diện cùng file; `textHash` nhận diện một slide sau chuẩn hoá.

### 2.3 Deck ingest

1. Upload object private, Deck `UPLOADED` (Idempotency-Key, replay 24h).
2. Worker đổi PPTX sang PDF bằng LibreOffice headless (profile riêng).
3. Poppler tách trang và text. Trang có dưới `MATCH_MIN_OCR_CHARACTERS` ký tự lớp chữ (scan) được Tesseract (`vie+eng`) đọc từ ảnh trang đã render; `Slide.textSource` ghi `PDF_TEXT` hoặc `TESSERACT`. Tesseract vẫn dưới ngưỡng ký tự hoặc có độ tin cậy trung bình dưới 50 (đọc từ output `tsv`) và `DECK_OCR_FALLBACK=CLAUDE_CLI` thì Claude CLI (`haiku`, `ServerOcrService.readImage`) đọc ảnh trang khi máy chủ đã mở Claude Agent cho chủ deck (`textSource: CLAUDE_CLI`). OCR lỗi hay bị từ chối thì giữ text tốt nhất đã có, deck vẫn `READY`. OCR chạy một lần lúc ingest; khớp ảnh chụp chỉ đọc `Slide.text` trong DB, không mở lại file.
4. Sinh ảnh trang, thumbnail, `fileHash`, `textHash`; Deck `READY`.
5. File lỗi, có mật khẩu hoặc vượt giới hạn thành `FAILED` kèm error code; `POST /decks/{id}/retry` chạy lại. Chỉ đánh `FAILED` ở lần thử cuối; job `RUNNING` quá hạn được reconcile khi worker khởi động.

### 2.4 Capture, khớp slide, sinh thẻ

1. Client lưu ảnh gốc ở `documentDirectory/slide-captures/` và outbox; Capture luôn có Course/Week.
2. Apple Vision (`VNRecognizeTextRequest`) chạy on-device. OCR lỗi hoặc rỗng thì Capture vẫn lưu; người học chọn slide tay hoặc `NONE`.
   Nếu người học chọn OCR server (cài đặt `ocrMode` trên máy), app thu ảnh về cạnh dài 2048 px rồi gửi `POST /captures/ocr`. Server cần host đã mở Claude Agent cho người dùng (`TUTOR_NOT_OFFERED`; từ Đợt 18 không cần tự bật gia sư), `CLAUDE_AGENT_NOT_READY` khi CLI chưa sẵn sàng, `SERVER_OCR_FAILED` khi CLI lỗi, ảnh tối đa 5 MiB, 20 lần/phút. Lỗi hoặc offline thì app lùi về Apple Vision và báo cho người học.
3. Client gửi metadata và OCR text với Idempotency-Key; tạo Capture không bao giờ kèm ảnh.
4. Matching (`server/src/slides/slides.service.ts`, `text-matching.ts`) so OCR text với slide `READY` trong Tuần: token cosine + coverage + bigram, lấy điểm cao hơn giữa token có dấu và token bỏ dấu, tối đa 4 ứng viên. Nếu điểm tốt nhất trong Tuần là `LOW`, xếp thêm slide của các tuần/chương khác cùng môn; ứng viên ngoài Tuần có `outsideWeek`, `weekId`, `weekTitle`. Mỗi ứng viên có `deckKind` (`LECTURE`/`EXERCISE`). Ngưỡng: `HIGH` khi score ≥ 0,75, `MEDIUM` khi ≥ 0,40, còn lại `LOW`; OCR dưới 15 ký tự trả `LOW` không ứng viên. `confidence` chỉ để hiển thị. Deck chưa `READY` thì Capture `PENDING` và được match lại khi ingest xong.
5. Người học xác nhận slide hoặc `NONE` (`POST /captures/{id}/confirm`, nhận slide của cùng môn, chặn slide môn khác bằng `CAPTURE_SLIDE_NOT_IN_WEEK`; Capture vẫn ở Tuần của nó, chặn khi đã có Card `ACCEPTED`). Sau đó worker `CARD_GENERATION` gửi OCR text và slide text tới provider của người học qua `LlmPort`.
6. Structured output được validate bằng schema có version; 1–3 Card mỗi Capture; `sourceQuote` không nằm trong slide text/OCR text thì `SUSPECT`; Card trùng trong Tuần bị loại. Card lưu `DRAFT`; `PATCH /cards/{id}` ACCEPT/REJECT (front ≤300, back ≤1000; chuyển sai → `CARD_INVALID_TRANSITION`); chỉ ACCEPT đặt lịch ôn đầu tiên.

Retry job tối đa 3 lần, exponential backoff, mọi job có idempotency key.

### 2.5 Ôn tập

Lịch mặc định 1/3/7/14 ngày rồi nhân đôi tới tối đa 365 ngày (bước 10): Nhớ tăng bậc, Quên về đầu, Mơ hồ giữ bậc; tự tin 4–5 làm quên hẹn lại sau 12 giờ, mơ hồ lùi một bước (`client/src/domain/review.ts`, `cardInterval`). Phiên ôn: thẻ `ACCEPTED` trước, ảnh v1 sau, 10 mục mỗi lượt rồi mời "Ôn tiếp", thẻ quên được luyện lại cuối phiên; confidence 1–5, chờ tối thiểu 3 giây, lật thẻ, xem nguồn. Ôn offline; `reviewCard` tính lịch trên máy, `syncCardReviews` đẩy outbox theo batch 100 rồi làm mới cache (`POST /reviews/sync`, `GET /cards/due?limit=10`; server bỏ qua thẻ không thuộc user hoặc không `ACCEPTED`). Nhắc cục bộ: đặt trước tối đa 7 notification, làm mới theo sự kiện (`refreshReviewReminder`).

### 2.5a Lần mở đầu và tab Hôm nay (Đợt 17, chỉ client)

- **Cổng mở app** (`client/app/index.tsx`, `client/src/settings/onboarding-gate.ts`): cờ thiết bị `onboarding.completed` trong bảng `settings` (không bị xoá khi đổi tài khoản). Chưa có cờ và chưa đăng nhập → `/welcome`; đã có phiên hoặc có môn trong cache → tự đặt cờ, vào thẳng app.
- **Thiết lập 5 bước:** `/welcome` (chọn "Máy chủ của tôi" / "Được bạn bè mời", nhập địa chỉ, kiểm tra `health/live` + `health/ready`, lời khuyên theo `connectionAdvice`: Tailscale `100.64/10` và `.ts.net`, HTTP bị iOS chặn, DB chưa sẵn sàng, cùng Wi-Fi) → `/login` → `/setup-ai` (Apple trên máy nếu có, khoá API riêng, AI hệ thống nếu server có) → `/courses/new?onboarding=1` → tab Hôm nay. Đăng nhập bắt buộc; bước AI và môn đầu bỏ qua được. Cài đặt → "Xem lại hướng dẫn bắt đầu" mở lại bước 4–5.
- **Tab Hôm nay** (`client/app/(tabs)/today.tsx`, tab đầu, thay tab Tiến độ cũ): một "Việc tiếp theo" theo thứ tự thẻ đến hạn → thẻ nháp → ảnh chưa gắn slide → chưa có môn → môn FULL chưa có tài liệu → buổi gia sư đang dở → chụp bài (`client/src/domain/today.ts`); danh sách "Bắt đầu" 5 bước tự tích; lịch tháng (ngày học = có lượt ôn Card/v1 hoặc có ảnh, theo giờ máy); 4 số liệu. Số liệu trên máy đọc trước (`client/src/db/today.repository.ts`), thẻ nháp và phiên gia sư lấy từ API sau, lỗi mạng bỏ qua (`features/today/load-today.ts`).
- **Token giao diện** cho màn mới: `client/src/theme/tokens.ts` (khoảng cách, cỡ chữ 13/16/20/34, bo góc, chạm tối thiểu 44).

### 2.5b Hiệu suất học (Đợt 20, chỉ client)

`client/app/performance.tsx` tính trên máy từ `card_cache` (mọi thẻ ACCEPTED) và `card_review_log` (`client/src/db/performance.repository.ts`, hàm thuần `client/src/domain/performance.ts`): độ thuộc theo `review_step` (vững = bước ≥ 2, cùng `domain/exam.ts`), tỉ lệ nhớ 8 tuần, thẻ hay quên 30 ngày, tự đánh giá đúng. Khi chọn một môn, phần gia sư lấy `GET /tutor/sessions?courseId=` (đánh giá, lộ trình). Lịch ôn vẫn chỉ trên máy.

### 2.6 Lớp AI (`server/src/ai/`)

`LlmPort { generate(request); probe() }` với adapter mỏng (`adapters.ts`): `ANTHROPIC`, `OPENAI`, `OPENAI_COMPATIBLE`, `GEMINI`, `DEEPSEEK`; `APPLE_ON_DEVICE`/`APPLE_PCC` không key, sinh thẻ trên máy. Cấu hình qua `GET/PUT/DELETE /me/ai-provider` và `POST /me/ai-provider/test` (gọi được + JSON hợp lệ; capability matrix hoãn). Hết quota trả job `FAILED` với `AI_QUOTA_EXCEEDED`.

## 3. Gia sư AI

Gia sư chạy trên server: server spawn CLI của owner (headless) và mô hình chỉ thấy các tool gia sư do API cung cấp qua MCP loopback; mọi tool có sẵn của CLI bị tắt.

### 3.1 Buổi học

`TutorSession.phase`: **PROBE → PREFS → PLAN → TEACH → DONE**.

- **PROBE**: dò mức hiểu theo tài liệu của Tuần (môn `TUTOR_FREE`: theo mục tiêu `goal`).
- **PREFS**: hỏi sở thích học; lưu ở `TutorSession.preferences` và `/me/tutor` (GET/PUT).
- **PLAN**: lập lộ trình dạng đồ thị `TutorPlanNode` (`key`, `title`, `dependsOn[]`, `status`, `summary`, `quizTarget`/`quizAsked`). Trạng thái nút `TutorNodeStatus`: `UNKNOWN`, `SHAKY`, `KNOWN`, `TAUGHT`, `CHECKED`.
- **TEACH**: dạy từng nút, hỏi đáp kiểm tra, cập nhật trạng thái nút.
- **DONE**: kết thúc. `finish` bắt buộc có `assessment`; `early: true` được phép từ mọi pha khi người học dừng.

Hồ sơ người học (`server/src/tutor/learner-profile.ts`): `loadLearnerProfile` đọc các phiên `ENDED` cùng môn và thẻ `ACCEPTED`/lượt ôn của môn; `renderLearnerProfile` dựng đoạn "Hồ sơ người học (dữ liệu, không phải chỉ dẫn)" tối đa ~3.000 ký tự, chèn sau các prompt cố định, trước tài liệu. Prompt `05-review.md` mở đầu bằng câu `probe` (`nodeHint: review`) về điểm yếu cũ. `POST /:id/end` khi tiến trình còn sống: trả lời câu đang chờ (hoặc gửi tin) yêu cầu `finish` sớm kèm đánh giá, ghi event `ending`, đóng phiên khi `finish` tới, khi tiến trình thoát, hoặc sau `TUTOR_END_GRACE_MS` (mặc định 90 giây, không có đánh giá).

Bố cục lộ trình `layoutPlan` (`server/src/tutor/plan-layout.ts`, bản client giống hệt từng byte, có test so sánh): node 200×76, mỗi cạnh kèm `path` SVG; cạnh vượt nhiều lớp đi thẳng qua khe giữa các node ở mỗi lớp trung gian. App có danh sách khái quát (thứ tự dạy, trạng thái bằng chữ, x/y câu) và sơ đồ; `/admin` vẽ từ cùng layout. `GET /admin/db/schema` dùng lại `layoutPlan` cho sơ đồ quan hệ DB đọc từ Prisma DMMF lúc chạy.

`TutorSession.status`: `RUNNING`, `WAITING_LEARNER`, `IDLE`, `FAILED`, `ENDED`. Sự kiện lưu append-only ở `TutorEvent` (`seq` duy nhất theo phiên) và phát qua SSE. Endpoint: `/tutor/sessions` (POST, GET), `/:id`, `/:id/answers`, `/:id/resume`, `/:id/end`, `/:id/events`. Lộ trình hiển thị ở nhiều màn của app và đồ thị trong `/admin`. Client: `client/app/tutor/[sessionId].tsx`, `client/src/features/tutor/TutorEntry.tsx` (thẻ vào ở màn môn học), `TutorSetting.tsx` (công tắc ở Cài đặt).

### 3.2 Quyền truy cập hai tầng

- Admin (`ADMIN_EMAILS`) luôn dùng được.
- Thành viên chỉ dùng khi host bật `ServerSetting.tutorForMembers` trong `/admin` **và** họ tự bật (`User.tutorOptIn`) trong Cài đặt.
- Server self-host cá nhân, xác thực dựa trên đăng nhập CLI của owner; `/admin` cảnh báo về điều khoản nhà cung cấp khi dùng gói đăng nhập cho thành viên. `ANTHROPIC_API_KEY`, nếu có, được ưu tiên hơn đăng nhập Claude CLI.

### 3.3 Registry runtime

- Interface `TutorRuntime` trong `server/src/ai/tutor-runtime/types.ts` (`id`, `label`, `toolPrefix`, `enabled()`, `models()`, `defaultModel()`, `readiness()`, `invalidate()`, `start()`, tuỳ chọn `authSource()` và `login`). `registry.ts` giữ hai runtime:
  - **Claude CLI** (`claude-runtime.ts`, `server/src/ai/claude-cli/`): `claude -p`, stream-json, MCP loopback với bearer token riêng từng tiến trình; bật bằng `CLAUDE_AGENT_ENABLED`.
  - **Codex CLI** (`server/src/ai/codex-cli/`: `args`, `env`, `events`, `login`, `process`, `readiness`, `codex-runtime.ts`): bật bằng `CODEX_AGENT_ENABLED`; đăng nhập device-auth từ `/admin` qua `RuntimeLogin`; cài trong Docker (xem [deployment](deployment.md)). Đây là mẫu để thêm runtime mới.
- Host chọn runtime mặc định cho phiên mới ở tab Runtime của `/admin` (`ServerSetting.tutorRuntime`, một mặc định cho cả server). Phiên đã tạo giữ runtime của mình (`TutorSession.runtime`).
- `GET /v1/ai/runtimes` báo trạng thái; app chỉ cho chọn runtime khi `ready` (có binary, đủ phiên bản tối thiểu, gọi thử thành công). Thẻ gia sư hiển thị tên runtime của server.

### 3.4 Antigravity — đã loại

Spike 13/11/2026 với `agy` 1.0.13 (binary Go native, arm64): **không đạt**, không có adapter. Ba phát hiện:

1. **MCP**: không có cờ khai báo MCP theo lần gọi; cấu hình chỉ ở file toàn cục `~/.gemini/config/mcp_config.json`, nên không đăng ký bridge theo từng phiên mà không sửa file của user (chưa xác minh `agy` tôn trọng `$HOME`).
2. **Đầu ra**: print mode chỉ in văn bản thuần; không có JSON/stream-json, conversation id, usage hay sự kiện tool call có cấu trúc.
3. **Linux headless**: đăng nhập mở trình duyệt với callback localhost, không có API key hay device flow được tài liệu hoá; chưa thấy bản Linux tải trực tiếp.

Thử lại khi `agy` >= 1.5.8 (changelog nhắc `--json-schema`, `--settings`, `agy acp`, `GEMINI_API_KEY`, `AGY_ADC_AUTH`): kiểm tra các cờ đó và test MCP bằng `HOME` tạm trong container. Khi có đủ ba điều kiện (MCP theo lần gọi có header, đầu ra máy đọc được, xác thực headless), viết adapter theo mẫu `codex-cli/`.

## 4. Widget iPhone

Widget iOS đếm thẻ (`card_cache`) và ảnh Photo v1 đến hạn (`client/src/widgets/review-snapshot.repository.ts`), ghi "thẻ đến hạn". Đã build Release cho iOS Simulator; chưa xác nhận trên iPhone thật.

### 4.1 Phạm vi và trạng thái hiển thị

Small và Medium: StudySnap, số thẻ đến hạn, mở Ôn tập; Medium thêm thời điểm tạo dữ liệu. Không hiện ảnh, tên môn, ghi chú, ID, tài khoản, token hay URL máy chủ; không sửa dữ liệu từ widget; không Live Activity/push.

| Trạng thái | Nội dung | Thao tác |
|---|---|---|
| Chưa nhận snapshot | Mở StudySnap để cập nhật | Mở ứng dụng |
| `totalCount = 0` | Chụp bài đầu tiên | `studysnap:///capture` |
| `dueCount = 0`, có dữ liệu | Chưa có thẻ đến hạn | `studysnap:///review` |
| `dueCount > 0` | Số thẻ đến hạn | `studysnap:///review` |
| Quá `validUntil` | Dữ liệu cũ, mở app để cập nhật | Mở Ôn tập |

Không dùng câu “Đã ôn xong hôm nay” vì cuối ngày vẫn có thể có thẻ đến hạn.

### 4.2 Dữ liệu và publisher (`client/src/widgets/`)

- `review-snapshot.ts`: snapshot `schemaVersion` 1 gồm `generatedAt`, `validUntil`, `totalCount`, `nextDueAt`, `entries` (date, dueCount). `review-snapshot.repository.ts` chỉ đọc `next_review_at` của `photos` (lọc `deleted_at`) và `card_cache`, không dùng hàm lấy phiên ôn (giới hạn 10 mục).
- 25 entry: hiện tại và mỗi giờ tiếp theo trong 24 giờ; thẻ đến hạn giữa hai entry có thể hiện chậm tới một giờ. Entry cuối và sau `validUntil` chuyển sang trạng thái dữ liệu cũ, không giữ count mãi.
- Publisher iOS (`publish.ios.ts`) chạy tuần tự sau create/review/delete, khi foreground và khi đổi ngôn ngữ; lỗi widget không làm hỏng thao tác học đã lưu. Xoá dữ liệu thay timeline bằng snapshot rỗng. Web/Android không có widget.

### 4.3 Tích hợp và build

- `expo-widgets` 57.0.27 + `@expo/ui` 57.0.26 (giữ Expo SDK 57). Kind `StudySnapReview`, extension `app.studysnap.mobile.widgets`, App Group `group.app.studysnap.mobile`, families `systemSmall`/`systemMedium`. Component nhận props đã dịch (Việt/Anh theo snapshot), dark/light theo môi trường widget.
- `client/ios` bị git bỏ qua; prebuild phải tái tạo extension và entitlements (đã kiểm tra chạy hai lần không tạo target trùng). Không sửa Xcode project tay; chạy prebuild trong bản sao tạm để không ghi đè native local.
- Quoting đường dẫn có khoảng trắng: patch pnpm `patches/expo-widgets@57.0.27.patch` và plugin `client/plugins/with-quoted-ios-bundle-script.js`.
- Simulator phải ký ad-hoc (`CODE_SIGNING_ALLOWED=YES CODE_SIGN_IDENTITY=-`): build không ký làm extension báo `client is not entitled` khi truy cập App Group và widget hiện đen. Trước khi cài bản mới chạy `python3 scripts/verify-widget-app.py /path/to/StudySnap.app` (kiểm tra chữ ký, App Group trong app/extension, widget JS bundle; entitlement Simulator nằm trong Mach-O `__TEXT,__entitlements`, hỗ trợ binary arm64 thin). Sau khi cài, mở app một lần để ghi timeline; widget còn giữ snapshot đen cũ thì gỡ rồi thêm lại.

### 4.4 Còn lại

Chưa làm: thêm widget và kiểm tra Small/Medium, deep link cold/warm start (route công khai chỉ chốt sau QA), App Group/provisioning/team và build máy thật (chưa có `DEVELOPMENT_TEAM`), test SQL trên SQLite runtime. Kịch bản nghiệm thu: cài mới → trạng thái không ảnh; 15 ảnh quá hạn → count 15 và mở Ôn tập; ôn/xoá làm count giảm, xoá hết về trạng thái không ảnh; offline/quá 24 giờ → trạng thái cũ rõ ràng; đổi múi giờ/DST không đổi timestamp UTC; hai theme, hai ngôn ngữ, chữ lớn không cắt số và không lộ nội dung bài học; deep link cold start không crash, chưa đăng nhập thì qua màn đăng nhập.

## 5. Ma trận yêu cầu

Trạng thái: `IMPLEMENTED` (có code và test tự động; “chờ UAT/đo” = còn kiểm thiết bị hoặc dataset thật), `PARTIAL`, `DEFERRED` (ngoài phase hiện tại), `REPLACED` (đã thay ở Đợt 8). Đây là trạng thái triển khai, không phải kết luận nghiệm thu: xem [status](status.md).

| ID | Yêu cầu | Nơi triển khai | Trạng thái |
|---|---|---|---|
| FR-01 | Course/Week; camera mặc định Tuần hiện tại | `client/app/(tabs)/courses.tsx`, `courses/[courseId].tsx`; `server/src/courses/` | PARTIAL (UAT đổi tài khoản, ownership integration test) |
| FR-02 | Nạp PDF/PPTX, Deck `READY` | Files picker + hàng đợi SQLite (retry, 401 chỉ tạm dừng); `server/src/decks/`, BullMQ + LibreOffice/Poppler/Sharp | PARTIAL (PPTX/failure fixtures, UAT; trang scan OCR bằng Tesseract + Claude từ Đợt 12) |
| FR-03 | Duyệt slide | Lưới thumbnail theo Deck; ảnh qua `/v1/media`; `SlideViewer` toàn màn hình | PARTIAL (chưa cache ảnh offline) |
| FR-04 | Capture theo ngữ cảnh, OCR on-device | `client/app/captures/new`, `vision-ocr`, outbox `capture_jobs`; `server/src/captures/` | IMPLEMENTED, chờ UAT |
| FR-05 | Marks/ghi chú vùng `[0,1]` | Chỉ note | DEFERRED |
| FR-06 | Khớp slide, bắt buộc chọn slide/`NONE` | Màn xác nhận (1 gợi ý + 3 lựa chọn), outbox offline; `server/src/slides/` | IMPLEMENTED, chờ đo top-1/top-3 |
| FR-07 | Highlight | — | DEFERRED |
| FR-08 | Sinh Card, kiểm quote, khử trùng | Processor `CARD_GENERATION` qua `LlmPort`; tab Thẻ ôn (Nháp) | IMPLEMENTED, chờ đo tỉ lệ Accept |
| FR-09 | Duyệt Card | `client/app/(tabs)/cards.tsx` (Nháp / Đã duyệt, sửa, bỏ); `PATCH /cards/{id}` | IMPLEMENTED, chờ UAT |
| FR-10 | AI provider (BYOK, Apple, hệ thống) | `client/app/ai-provider.tsx`; `/me/ai-provider`; `key-cipher.ts`, `url-guard.ts` | IMPLEMENTED, chờ thử key thật |
| FR-11 | Probe rút gọn | Nút Kiểm tra; `POST /me/ai-provider/test` | PARTIAL (capability matrix hoãn) |
| FR-12 | Fallback provider | `LlmPort` + adapter; chưa có chain | DEFERRED |
| FR-13 | Quota/usage | Rate limit toàn cục, retry job; chưa có `AiUsage` | PARTIAL |
| FR-14 | Lịch ôn 1/3/7/14 (giãn tới 365 ngày) | `card_cache` + `card_review_outbox` + `card_review_log` (SQLite v13–v14); `/cards/due`, `/reviews/sync` | IMPLEMENTED, chờ UAT offline→online, 2 thiết bị |
| FR-15 | Phiên ôn (confidence, 3 giây, lật thẻ) | Tab Ôn tập (lọc theo môn, ôn tiếp sau 10 thẻ, luyện lại thẻ quên, ôn trước hạn) | IMPLEMENTED, chờ UAT |
| FR-16 | Nhắc cục bộ | `refreshReviewReminder` | IMPLEMENTED, chờ UAT |
| FR-17 | Heatmap | Lịch tháng ở Hôm nay (ôn thẻ + ảnh, theo nhật ký trên máy); màn Hiệu suất học | IMPLEMENTED, chờ UAT |
| FR-18 | Publish Course Pack | Thay bằng chia sẻ môn học trong server (chỉ đọc, `/shared/*`) | REPLACED (Pack: DEFERRED) |
| FR-19 | Import Course Pack | — | DEFERRED |
| FR-20 | Báo cáo/gỡ Pack | Báo cáo vi phạm đã gỡ; host dùng `courseSharing` ở `/admin` | REPLACED |
| FR-21 | Migration Photo v1 | Photo v1 chạy song song | DEFERRED |
| FR-22 | Xoá dữ liệu | Xoá cache/queue/file khi logout hoặc xoá tài khoản; FK cascade; xoá prefix `users/<id>/` trên MinIO | PARTIAL (xoá Course cascade object, UAT) |
| FR-23 | Gia sư AI trên server | Mục 3; `server/src/tutor/`, `server/src/ai/tutor-runtime/`, `client/app/tutor/` | IMPLEMENTED, chờ smoke CLI thật và UAT |

### 5.1 Kiến trúc và NFR

| Hạng mục | Bằng chứng | Trạng thái |
|---|---|---|
| Expo + SQLite + file private | `client/src/db/database.ts`, `migrations.ts` (v7 Capture outbox, v8 confirm, v9 card/review outbox, … v13 nhật ký ôn, v14 lịch giãn và ngày thi) | IMPLEMENTED |
| Module server | `server/src/app.module.ts`: admin, ai, ai-provider, auth, captures, cards, courses, decks, jobs, shared, slides, storage (gồm `media`), tutor, status, health | IMPLEMENTED |
| OpenAPI | `contracts/openapi.yaml` v0.3.0, mọi endpoint đã có implementation | IMPLEMENTED |
| Redis/MinIO | `docker-compose.yml`, `jobs/processing-queue.service.ts`, StorageService; thiếu observability | PARTIAL |
| Production deploy | `deploy/docker-compose.production.yml`, `server/Dockerfile`, `scripts/setup-server.sh`; trang `/status` + worker heartbeat; chưa chạy trên VPS thật | PARTIAL |
| Backup/restore | `deploy/backup.sh`, `deploy/restore.sh`; chưa có bằng chứng restore drill v2 | PARTIAL |

Mục tiêu NFR: PDF 30 trang <2 phút; match <5 giây; sinh thẻ <30 giây/capture; mở queue local <1 giây; 10 người dùng, tối đa 2 AI job đồng thời/người (đề xuất). Hầu hết chưa có benchmark. Mục tiêu chất lượng, đo và báo cáo trên dataset 20–30 cặp ảnh/slide và ~30 card, không chặn phát triển: matching top-1 ≥85%, top-3 ≥95%; Card chấp nhận hoặc sửa nhẹ ≥60%; Card sai kiến thức ≤5%. Rubric chấm (một người chấm, ghi tên và ngày): Chấp nhận = đúng, rõ, quote khớp nguồn; Sửa nhẹ = đúng, chỉ sửa chữ ≤20%; Loại = sai, không liên quan hoặc trùng; Sai kiến thức = mâu thuẫn với nguồn. Mỗi thay đổi liên kết: đặc tả → OpenAPI/schema → mã → test → kết quả chạy → trạng thái; không chuyển `PARTIAL` thành đạt chỉ vì có skeleton.

## 6. Bảo mật và giới hạn

- **Ownership**: mọi tài nguyên Course/Week/Deck/Slide/Capture/Card kiểm theo `ownerId`; chia sẻ môn học chỉ đọc qua `/shared/*` và chỉ khi `courseSharing` và `sharedWithServer` cùng bật. Cần mở rộng test truy cập trái quyền cho mọi tài nguyên.
- **Mã hoá key**: AES-256-GCM (`server/src/ai/key-cipher.ts`), master key `AI_KEY_ENCRYPTION_KEY`; key write-only, API chỉ trả `last4`; không log plaintext key. Xoay khoá hoãn.
- **SSRF guard** (`server/src/ai/url-guard.ts`, `http.ts`): `baseUrl` tuỳ chỉnh chỉ cho `OPENAI_COMPATIBLE`; HTTPS, host công khai, kiểm DNS/IP, chặn private/loopback/link-local/cloud metadata, pin IP đã kiểm, giới hạn response/timeout, không redirect sang host khác. Endpoint nội bộ (Ollama, 9Router) chỉ qua allowlist của admin và provider hệ thống; điện thoại không gọi `localhost` của server.
- **Quyền riêng tư**: ảnh Capture không rời thiết bị, trừ khi người học bật OCR server (ảnh qua Claude CLI trên máy chủ, không lưu); chỉ OCR text và slide text tới provider, người học đồng ý rõ dữ liệu gửi đi; log không chứa key, ảnh hay OCR text; xoá tài khoản (yêu cầu mật khẩu) cascade DB và MinIO.
- **Admin guard**: `AdminGuard` (`server/src/admin/admin.guard.ts`) chỉ cho email trong `ADMIN_EMAILS` (phân tách bằng dấu phẩy, không phân biệt hoa thường), trả 403 `ADMIN_REQUIRED` nếu không.
- **CSP của `/admin`** (`ADMIN_WEB_CSP`): `default-src 'none'`; `script-src`, `style-src`, `connect-src` chỉ `'self'`; `img-src 'self' data: http: https:`; `base-uri 'none'`; `form-action 'none'`; `frame-ancestors 'none'`. Không có `unsafe-inline`, nên console dựng DOM bằng thuộc tính/class và không render dữ liệu server thành HTML hoặc style nội tuyến. Trang `/admin/*` phục vụ ngoài tiền tố API; dữ liệu lấy từ `/<prefix>/admin/*` bằng JWT của admin.
- **Quản lý DB** (`server/src/admin/db/db-policy.ts`): model không có trong chính sách là chỉ đọc, không xoá được; chỉ sửa các cột văn bản/cờ/enum liệt kê, không bao giờ sửa khoá, đường dẫn, hash, bộ đếm hay timestamp do Prisma quản lý; cột bytes luôn bị che. Cột che: `User.passwordHash`, `Session.tokenHash`, `UserAiProvider.keyCiphertext/keyIv/keyTag`, `IdempotencyRecord.fingerprint/response`. `AuditLog`, `TutorEvent`, `TutorPlanNode` không xoá được.
- **Gia sư**: CLI bị tắt mọi tool sẵn có; bridge MCP bind loopback với bearer token riêng từng tiến trình; thành viên cần hai lớp đồng ý (host mở, tự bật).
- **Tin cậy**: worker restart-safe, job idempotent; backup PostgreSQL + MinIO có `deploy/backup.sh`, `restore.sh`.
- **Bản quyền**: Course Pack (Post-MVP) không được chứa slide hay ảnh gốc.
- **Khả dụng**: Dynamic type, accessibility label, touch target; không chỉ dựa vào màu.
