# StudySnap — các bước triển khai MVP iPhone-first

- **Ngày lập:** 30/10/2026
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
- Nhập PDF/PPTX từ Files và iOS Share Sheet.
- Server xử lý PDF/PPTX; iPhone không chuyển đổi hoặc tách trang.
- Apple Vision OCR trước, server OCR fallback khi cần.
- Hệ thống gợi ý slide nhưng người dùng phải xác nhận hoặc chọn “Không thuộc slide”.
- AI tạo Card nháp có nguồn; người dùng Accept/Edit/Reject.
- Chỉ Card được chấp nhận mới vào lịch ôn.

### Chủ động hoãn

- Study Note và Highlight editor nâng cao.
- Course Pack, marketplace và thay đổi Social.
- Android/web production parity.
- Widget mới.
- BYOK và giao diện quản lý nhiều AI provider.
- Embedding/CLIP, realtime job update và multi-device sync đầy đủ.

---

## 2. Thứ tự triển khai tổng thể

| Bước | Trọng tâm | Kết quả cần đạt |
|---|---|---|
| 0 | Spike kỹ thuật | Chứng minh ingest, OCR, matching và Card AI khả thi |
| 1 | Contract và dữ liệu | OpenAPI, Prisma và trạng thái nghiệp vụ ổn định |
| 2 | Course/Week | Người dùng đăng nhập, tạo môn và tự có các tuần |
| 3 | Deck/Slide server | Upload PDF/PPTX và nhận danh sách slide đã xử lý |
| 4 | Nhập tài liệu trên iPhone | Files picker trước, Share Sheet sau |
| 5 | Capture và OCR hybrid | Ảnh lưu an toàn; Vision trước, server fallback |
| 6 | Matching và xác nhận | Top candidates trong Week, không tự gắn sai |
| 7 | Card AI nháp | Sinh, kiểm chứng nguồn và duyệt Card |
| 8 | Ôn tập và migration | Accepted Card dùng scheduler; giữ dữ liệu v1 |
| 9 | Pilot và vận hành | Device UAT, NFR, backup/restore và quality gate |

---

## 3. Bước 0 — Spike trước khi xây nhiều giao diện

### Việc cần làm

- [ ] Chuẩn bị bộ dữ liệu nhỏ gồm PDF/PPTX thật, ảnh chụp slide và đáp án slide đúng.
- [ ] Thử chuyển PPTX sang PDF bằng LibreOffice headless.
- [ ] Thử lấy text và ảnh từng trang bằng Poppler.
- [ ] Thử Apple Vision OCR với ảnh tiếng Việt/Anh trên iPhone cũ và mới.
- [ ] Thử OCR server cho trường hợp Vision thất bại.
- [ ] Thử matching theo token/TF-IDF/fuzzy coverage trong phạm vi một Week.
- [ ] Thử sinh 1–3 Card JSON có `sourceQuote` từ slide text/OCR text.
- [ ] Ghi thời gian, độ chính xác và lỗi theo từng mẫu.

### Cổng quyết định

Chỉ đi tiếp toàn bộ MVP khi kết quả ban đầu gần đạt:

- top-1 matching từ 85%;
- top-3 matching từ 95%;
- Card chấp nhận hoặc chỉ sửa nhẹ từ 60%;
- Card sai kiến thức trong mẫu thủ công không quá 5%.

Nếu chưa đạt, ưu tiên sửa OCR, chuẩn hóa text và scoring. Chưa thêm embedding/CLIP ngay.

---

## 4. Bước 1 — Chốt OpenAPI và mô hình dữ liệu

### Server entities tối thiểu

- [ ] `Course`
- [ ] `Week`
- [ ] `Deck`
- [ ] `Slide`
- [ ] `Capture`
- [ ] `Card`
- [ ] `CardReview`
- [ ] `ProcessingJob`

### Trạng thái cần chốt

- Deck: `UPLOADED`, `PROCESSING`, `READY`, `FAILED`.
- Capture match: `PENDING`, `SUGGESTED`, `CONFIRMED`, `NONE`.
- Card: `DRAFT`, `ACCEPTED`, `REJECTED`.
- Card flag: `OK`, `SUSPECT`.
- Job: `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED`.

### API tối thiểu

- [ ] Course CRUD/list và Week list/current.
- [ ] Upload Deck, đọc Deck status và danh sách Slide.
- [ ] Tạo Capture, yêu cầu matching, xác nhận Slide hoặc `NONE`.
- [ ] Đọc và cập nhật Card nháp.
- [ ] Đọc Card đến hạn và đồng bộ CardReview.
- [ ] Đọc ProcessingJob status.

### Hoàn thành khi

- `contracts/openapi.yaml` mô tả đầy đủ lát dọc MVP.
- Prisma migration chạy được trên database sạch và database hiện có.
- Ownership, idempotency và error code đã được định nghĩa trước khi viết UI.

---

## 5. Bước 2 — Đăng nhập bắt buộc và Course/Week

### Server

- [ ] Thêm module Course/Week.
- [ ] Khi tạo Course, sinh Week 1–N trong một transaction.
- [ ] Tính Week hiện tại theo ngày server.
- [ ] Kiểm tra mọi Course/Week thuộc người dùng đang đăng nhập.

### Client

- [ ] Chặn các route học tập nếu chưa có session.
- [ ] Tạo Course list/create/detail.
- [ ] Course form gồm tên, mã tùy chọn, ngày bắt đầu và số tuần.
- [ ] Thêm Week selector; mặc định Week hiện tại nhưng cho đổi tay.
- [ ] Cache Course/Week trong SQLite.
- [ ] Nhớ Course/Week dùng gần nhất cho camera và import.

### Hoàn thành khi

Người dùng đăng nhập, tạo Course và thấy đầy đủ các Week được sinh tự động; camera/import luôn biết Course và Week mục tiêu.

---

## 6. Bước 3 — Pipeline PDF/PPTX trên server

### API

- [ ] Nhận multipart upload với idempotency key.
- [ ] Kiểm tra quyền, magic bytes, MIME, dung lượng và phần mở rộng.
- [ ] Lưu file nguồn private vào MinIO.
- [ ] Tạo Deck và enqueue job; API không xử lý tài liệu trực tiếp.

### Worker

- [ ] Tách API process và worker process.
- [ ] Dùng BullMQ với Redis hiện có.
- [ ] PPTX → PDF bằng LibreOffice headless.
- [ ] PDF → page text, page image và thumbnail bằng Poppler.
- [ ] Lưu Slide theo đúng thứ tự.
- [ ] Trang không có text được đánh dấu cần OCR server.
- [ ] Có timeout, retry, error code và cleanup thư mục tạm.
- [ ] Retry không sinh Slide trùng.

### Self-host

- [ ] Thêm LibreOffice, Poppler và font cần thiết vào worker image.
- [ ] Cấu hình concurrency thấp và resource limits.
- [ ] Thêm worker health/heartbeat.
- [ ] Backup bao gồm PostgreSQL và MinIO objects mới.

### Hoàn thành khi

Một PDF và một PPTX khoảng 30 trang đều chuyển từ upload sang `READY`, có đủ thumbnail, ảnh trang và text; API vẫn phản hồi bình thường trong lúc worker chạy.

---

## 7. Bước 4 — Nhập tài liệu trên iPhone

### 4A. Files picker — làm trước

- [ ] Thêm `expo-document-picker`.
- [ ] Nút “Nhập slide” trong Week nhận PDF/PPTX.
- [ ] Hiển thị tên, loại, dung lượng và Course/Week trước khi upload.
- [ ] Mở rộng durable upload queue hiện có thay vì tạo queue thứ hai.
- [ ] Hiển thị `UPLOADED/PROCESSING/READY/FAILED` và nút retry phù hợp.

### 4B. Share Sheet — làm sau khi Files picker ổn định

- [ ] Tạo iOS Share Extension nhận PDF/PPTX.
- [ ] Extension chỉ copy file và manifest vào App Group.
- [ ] Main app đọc inbox rồi yêu cầu đăng nhập/chọn Course/Week.
- [ ] Main app đưa file vào cùng upload queue với Files picker.
- [ ] Dọn inbox sau khi nhận file an toàn.
- [ ] Xử lý app đóng, chưa đăng nhập, nhiều file, file trùng và extension bị kill.

### Hoàn thành khi

Một tài liệu từ Files hoặc Share Sheet đều đi vào cùng một pipeline, không bị upload trùng và người dùng luôn biết tài liệu thuộc môn/tuần nào.

---

## 8. Bước 5 — Capture và OCR hybrid

### Client

- [ ] Giữ ảnh gốc trong app-private storage.
- [ ] Capture luôn có Course/Week trước khi lưu.
- [ ] Thêm Expo native module dùng `VNRecognizeTextRequest`.
- [ ] Vision trả text, confidence và lỗi rõ ràng.
- [ ] Chạy OCR ngoài UI/JS thread.
- [ ] Nếu đủ chất lượng, chỉ gửi OCR text để matching.
- [ ] Nếu yếu/rỗng/lỗi, tạo ảnh dẫn xuất nén, strip metadata và enqueue server OCR.
- [ ] Capture vẫn lưu được khi offline hoặc OCR lỗi.

### Server

- [ ] Nhận ảnh dẫn xuất fallback, không yêu cầu ảnh gốc.
- [ ] Lưu object tạm có retention.
- [ ] OCR server chạy trong worker.
- [ ] Dọn object tạm sau xử lý hoặc khi hết retention.

### Hoàn thành khi

Capture không mất khi app bị kill/mất mạng; máy đủ khả năng dùng Vision, trường hợp không đủ tự chuyển server mà không bắt người dùng thao tác kỹ thuật.

---

## 9. Bước 6 — Matching và xác nhận Slide

### Server matcher

- [ ] Chuẩn hóa Unicode, chữ thường và dấu câu nhưng giữ dấu tiếng Việt.
- [ ] Chỉ tìm Slide trong Week đã chọn.
- [ ] Kết hợp TF-IDF/token cosine, OCR-to-slide coverage và fuzzy token overlap.
- [ ] Trả tối đa bốn candidate với score, thumbnail và excerpt.
- [ ] Không trả kết quả chắc chắn giả khi dữ liệu quá yếu.

### Client confirmation

- [ ] Hiển thị ảnh chụp và đề xuất chính.
- [ ] Hiển thị tối đa ba lựa chọn khác.
- [ ] Bắt buộc chọn một Slide hoặc “Không thuộc slide”.
- [ ] Không tự confirm trong MVP.
- [ ] Nếu Deck chưa `READY`, để Capture chờ rồi tự match lại.
- [ ] Confirmation idempotent.

### Hoàn thành khi

Người dùng có thể sửa mọi gợi ý sai trước khi AI tạo Card; kết quả top-1/top-3 đạt quality gate trên dataset thật.

---

## 10. Bước 7 — Card AI nháp và duyệt

### Server/worker

- [ ] Tạo `LlmPort`, nhưng MVP chỉ dùng một provider hệ thống cấu hình bằng secret/env.
- [ ] Input gồm Slide text, OCR text và ghi chú nếu có.
- [ ] Sinh tối đa 1–3 Card mỗi Capture.
- [ ] Structured output bắt buộc `front`, `back`, `sourceQuote`.
- [ ] Validate schema và kiểm tra quote nằm trong nguồn.
- [ ] Quote không kiểm chứng được → `SUSPECT`.
- [ ] Loại Card trùng trong cùng Week.
- [ ] Lưu prompt/schema version và usage cơ bản.

### Client

- [ ] Draft inbox theo Week.
- [ ] Xem câu hỏi, đáp án, nguồn và Slide/Capture liên quan.
- [ ] Accept, Edit rồi Accept, hoặc Reject.
- [ ] Chỉ Accept mới tạo lịch ôn đầu tiên.

### Hoàn thành khi

Người dùng luôn kiểm soát Card trước khi học; Card không có nguồn hợp lệ được cảnh báo rõ và không âm thầm coi là chính xác.

---

## 11. Bước 8 — Ôn tập và migration v1

- [ ] Chuyển review queue sang Card `ACCEPTED`.
- [ ] Tái sử dụng scheduler 1/3/7/14, confidence, chờ 3 giây và queue tối đa 10.
- [ ] Card cache cho phép mở phiên ôn offline dưới 1 giây.
- [ ] CardReview là event append-only, có device event ID.
- [ ] Migrate Photo cũ thành Card `PHOTO` trong Course “Chưa phân loại”.
- [ ] Giữ nguyên review history cũ.
- [ ] Migration chạy transaction, idempotent và chịu được việc app bị ngắt.
- [ ] Chưa xoá bảng/luồng v1 trong cùng đợt migration đầu.

### Hoàn thành khi

Người dùng cũ không mất ảnh hoặc lịch sử ôn; Card mới và Photo cũ đều ôn được qua cùng scheduler.

---

## 12. Bước 9 — Pilot và vận hành

### Kiểm thử thiết bị

- [ ] Một iPhone cũ trong phạm vi hỗ trợ và một iPhone mới.
- [ ] Files picker và Share Sheet từ Files, Mail/Safari.
- [ ] Camera/Vision ở ảnh rõ, mờ, loá, tiếng Việt và tiếng Anh.
- [ ] Chụp offline, kill/reopen app và resume queue.
- [ ] Notification và phiên ôn offline.

### Kiểm thử server

- [ ] Load test khi ingest và OCR chạy đồng thời.
- [ ] Worker restart/idempotency test.
- [ ] Ownership và truy cập trái quyền.
- [ ] File hỏng, password, quá lớn và timeout.
- [ ] PostgreSQL + MinIO backup/restore drill.
- [ ] Kiểm tra log không chứa API key, ảnh hoặc OCR text nhạy cảm.
- [ ] Kiểm tra derivative hết retention đã bị xoá.

### Quyết định pilot

Chỉ pilot khi:

- ingest PDF/PPTX ổn định;
- matching đạt gate;
- Card AI đạt gate;
- không mất Capture khi offline/app kill;
- retry không tạo dữ liệu trùng;
- luồng xoá và restore đã được kiểm thử.

---

## 13. Trọng tâm gần nhất

Thứ tự công việc ngay sau tài liệu này:

1. **Tạo dataset spike** gồm PDF/PPTX và ảnh chụp có ground truth.
2. **Chạy spike ingest/OCR/matching/Card**, ghi số liệu thay vì dự đoán.
3. **Chốt OpenAPI và Prisma** dựa trên kết quả spike.
4. **Xây Course/Week và Deck ingest** thành lát dọc server đầu tiên.
5. **Làm Files picker** để có luồng iPhone → server hoàn chỉnh.
6. Sau đó mới làm **Share Extension, Vision OCR, confirmation và Card AI UI**.

Không nên bắt đầu bằng Share Extension, widget hoặc giao diện AI provider vì các phần đó chưa chứng minh giá trị cốt lõi và làm tăng phạm vi sớm.

## 14. Cách theo dõi tiến độ

Mỗi bước chỉ đánh dấu hoàn tất khi có đủ:

- contract/schema;
- implementation client/server/worker liên quan;
- automated test;
- kết quả chạy thực tế;
- kiểm tra security/privacy tương ứng;
- cập nhật [ma trận truy vết](trace.md).

Có code hoặc có màn hình chưa đồng nghĩa đã hoàn thành nếu chưa qua luồng end-to-end và tiêu chí của bước.
