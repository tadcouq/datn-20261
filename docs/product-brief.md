# StudySnap — hồ sơ sản phẩm cho báo cáo đồ án

Tài liệu này mô tả StudySnap đủ chi tiết để một người (hoặc một agent) chưa từng mở mã nguồn viết được
báo cáo đồ án quanh sản phẩm: bài toán, người dùng, chức năng, luồng sử dụng thực tế, kiến trúc, điểm
mạnh của một sản phẩm edtech, và cả điểm yếu, thiếu sót, rủi ro. Viết ngày 05/12/2026 từ nhánh `demo`
(commit `cc6f151`, hết Đợt 21); mục 6 (cơ chế gia sư) bổ sung 06/12/2026.

## 0. Cách dùng tài liệu này

- **Nguồn chân lý** theo thứ tự: mã nguồn và `git log` > `docs/status.md` (hiện trạng, đã/chưa kiểm
  chứng, giả định chờ duyệt, lịch sử theo Đợt, lỗi đã biết) > `docs/architecture.md` (kiến trúc, quyết
  định D-xx, ma trận yêu cầu FR-xx) > tài liệu này. Tài liệu này là bản tổng hợp để viết báo cáo, không
  thay các tài liệu trên.
- **Không viết quá sự thật.** Phân biệt ba mức như `docs/status.md`: *có code và test tự động*; *đã chạy
  thật* (Docker, HTTP, Simulator, CLI thật); *chưa kiểm chứng* (iPhone thật, người dùng thật, số đo chất
  lượng). Sản phẩm **chưa** có khảo sát người dùng hay số đo hiệu quả học tập; đừng viết như thể đã có.
- **Sơ đồ trực quan** (HTML tương tác, không nằm trong git, ở thư mục `archify/` của checkout chính,
  dựng lại 05/12/2026): `studysnap-runtime-architecture.html` (kiến trúc runtime),
  `studysnap-database-erd.html` (17 bảng, sinh từ `server/prisma/schema.prisma`),
  `studysnap-db-dataflow.html` (luồng đọc/ghi dữ liệu), `studysnap-user-journey.html` (hành trình người
  học). Các sơ đồ Mermaid trong tài liệu này là bản rút gọn dùng được khi chỉ có file `.md`.
- **Đồ thị mã nguồn** (graphify) ở `graphify-out/` của checkout chính, dựng 05/12/2026 từ `demo`:
  451 file, 3.140 node, 6.979 cạnh, 125 cộng đồng. Dùng để tìm đường trong mã, không dùng làm bằng chứng.

## 1. Tóm tắt một trang

**StudySnap** là ứng dụng học tập *iPhone-first* cho sinh viên đại học, chạy trên **máy chủ tự host**
(một máy tính cá nhân hoặc server Linux của người học/nhóm học). Sinh viên tạo môn học, đưa slide bài giảng
(PDF/PPTX) vào, chụp ảnh bảng/vở trên lớp; AI đọc chữ, khớp ảnh với đúng slide, soạn **thẻ ôn nháp có trích
dẫn nguồn**; người học duyệt thẻ rồi **ôn theo lịch giãn cách** (offline được). Một **gia sư AI** (Claude
hoặc Codex chạy trên máy chủ) dạy theo **lộ trình dạng sơ đồ node**, tự đánh giá mức hiểu sau mỗi buổi,
nhớ điểm yếu theo môn và viết thêm thẻ ôn cho chỗ còn hổng. Màn **Hôm nay** luôn chỉ ra việc nên làm tiếp;
màn **Hiệu suất học** cho thấy độ thuộc, tỉ lệ nhớ, thẻ hay quên và mức sẵn sàng thi theo từng môn.

| Hạng mục | Nội dung |
|---|---|
| Bài toán | Sinh viên chụp slide/bảng rất nhiều nhưng hiếm khi xem lại; ôn dồn trước thi; tự học thiếu người hướng dẫn; công cụ AI phổ biến lại gửi dữ liệu học tập ra ngoài và tốn phí. |
| Giải pháp | Biến "ảnh chụp + slide" thành thẻ ôn có nguồn, ôn theo khoa học trí nhớ (giãn cách, gợi nhớ chủ động, tự đánh giá độ chắc chắn), kèm gia sư cá nhân hoá, trên hạ tầng do người học kiểm soát. |
| Người dùng | Người học (chủ yếu sinh viên), thành viên được mời dùng chung máy chủ, chủ máy chủ (quản trị). |
| Nền tảng | App iOS (Expo/React Native), máy chủ NestJS + PostgreSQL + Redis + MinIO trong Docker, web quản trị tĩnh `/admin`. |
| Khác biệt | AI là lõi nhưng **người học luôn quyết** (không tự gắn slide, thẻ AI chỉ là nháp); **riêng tư trước** (ảnh không rời máy, AI trên iPhone miễn phí, tự host); **offline-first** khi ôn; gia sư có **trí nhớ theo môn** và **lộ trình trực quan**. |
| Trạng thái | 21 đợt phát triển (12/10–05/12/2026), 170 commit; 401 test server + 201 test client pass; chạy thật trên Docker, HTTP, iOS Simulator; **chưa** nghiệm thu trên iPhone thật và chưa có người dùng thật. |

## 2. Bối cảnh và bài toán (góc nhìn edtech)

1. **Thông tin vào nhiều, nhớ lại ít.** Sinh viên chụp slide, bảng, vở bằng điện thoại; ảnh nằm lẫn trong
   thư viện ảnh, không gắn với môn hay bài, gần như không được xem lại.
2. **Ôn tập kém hiệu quả.** Đọc lại và ôn dồn (cramming) là thói quen phổ biến, trong khi nghiên cứu khoa
   học nhận thức cho thấy **ôn giãn cách (spacing)** và **gợi nhớ chủ động (retrieval practice / testing
   effect)** cho trí nhớ dài hạn tốt hơn. Làm thẻ tốt lại tốn công nên ít ai duy trì.
3. **Thiếu người hướng dẫn cá nhân.** Gia sư 1-1 hiệu quả nhưng đắt; chatbot chung không biết người học
   đang hổng chỗ nào, không bám tài liệu môn học, không nhớ buổi trước.
4. **Riêng tư và chi phí AI.** Ảnh vở, tài liệu môn học, lịch sử học là dữ liệu cá nhân; nhiều dịch vụ AI
   gửi chúng lên đám mây bên thứ ba và tính phí theo lượt.

StudySnap nhắm vào cả bốn điểm: thu thập ít ma sát (chụp là gắn môn), AI soạn thẻ có trích dẫn để người học
chỉ việc duyệt, lịch ôn giãn cách chạy offline, gia sư bám tài liệu và nhớ người học, và hạ tầng tự host với
nhiều lựa chọn AI (miễn phí trên iPhone, khoá API riêng, AI của máy chủ).

## 3. Người dùng và vai trò

| Vai trò | Ai | Làm gì | Ở đâu |
|---|---|---|---|
| **Người học** | Sinh viên dùng app hằng ngày | Tạo môn, tải tài liệu, chụp bài, duyệt thẻ, ôn, học với gia sư, xem hiệu suất | App iPhone |
| **Thành viên được mời** | Bạn cùng lớp/nhóm dùng chung máy chủ của một người | Như người học; xem môn được chia sẻ (chỉ đọc); dùng gia sư nếu chủ máy chủ mở | App iPhone |
| **Chủ máy chủ (admin)** | Người tự host (thường cũng là một người học) | Cài máy chủ, đăng nhập CLI gia sư, mở quyền cho thành viên, theo dõi người dùng, chi phí, nhật ký | Máy chủ + web `/admin` |

Persona dùng trong các use case bên dưới: **Lan**, sinh viên năm 2, học *Giải tích 3* (môn FULL, có slide,
thi ngày 20/12) và *Tiếng Anh chuyên ngành* (chủ yếu chụp vở). Lan tự host StudySnap trên MacBook ở nhà, dùng
Tailscale để iPhone kết nối khi ở trường. **Minh** là bạn cùng nhóm, được Lan mời dùng chung máy chủ.
(Persona và số liệu trong ví dụ là minh hoạ, không phải dữ liệu người dùng thật.)

## 4. Kiến trúc tổng thể

```mermaid
flowchart LR
  subgraph iPhone["iPhone (app Expo / React Native)"]
    UI["Màn hình: Hôm nay · Môn học · Chụp · Thẻ ôn · Ôn tập\nAI · Hiệu suất · Gia sư"]
    SQL[("SQLite: cache môn/thẻ,\nhàng đợi upload/capture,\nnhật ký ôn + outbox")]
    VIS["Apple Vision OCR\nApple Intelligence (tuỳ chọn)"]
  end
  subgraph Host["Máy chủ tự host (Docker)"]
    API["API NestJS /v1\nauth, môn, tài liệu, capture,\nthẻ, ôn, gia sư, admin, media"]
    W["deck-worker\nLibreOffice · Poppler · Tesseract\nsinh thẻ AI"]
    PG[("PostgreSQL\n17 bảng")]
    R[("Redis / BullMQ")]
    M[("MinIO\nfile tài liệu, ảnh trang")]
    CLI["Claude CLI / Codex CLI\n(gia sư, OCR máy chủ)"]
    ADM["Web /admin + /status"]
  end
  LLM["Provider AI ngoài\n(khoá API: Anthropic, OpenAI,\nGemini, DeepSeek, tương thích OpenAI)"]
  UI <--> SQL
  UI --> VIS
  UI -- "HTTPS/HTTP qua LAN, Tailscale\nhoặc tailscale serve" --> API
  API --> PG & R & M
  R --> W
  W --> M & PG
  API --> CLI
  W --> LLM
  ADM --> API
```

- **Client** `client/`: Expo 57 / React Native 0.86, development build (không dùng Expo Go), iOS 16.4+.
  Dữ liệu cục bộ trong SQLite (nhiều lần nâng cấp schema có migration), ảnh gốc giữ trong thư mục riêng của app.
- **Server** `server/`: NestJS + Prisma/PostgreSQL, Redis + BullMQ cho việc nền, MinIO lưu file. API bọc
  phản hồi `{ data, traceId }`; hợp đồng `contracts/openapi.yaml` (74 đường dẫn).
- **Worker** riêng (`server/src/worker.ts`): chuyển PPTX → PDF → ảnh trang + chữ, OCR trang scan, sinh thẻ AI.
- **Gia sư**: tiến trình CLI (Claude CLI hoặc Codex CLI) chạy trong container `api`, dùng đăng nhập của chủ
  máy chủ, nói chuyện với server qua cầu công cụ MCP; người học nhận luồng sự kiện SSE.
- **Truy cập từ xa**: IP LAN, IP Tailscale `100.x`, hoặc HTTPS qua `tailscale serve`
  (`scripts/tailscale-https.sh`). Ảnh slide đi qua `GET /v1/media` (liên kết ký HMAC, sống 300 giây) nên
  hiển thị đúng với bất kỳ địa chỉ máy chủ nào.
- **Triển khai production**: Caddy HTTPS, sao lưu/khôi phục (`docs/deployment.md`).

## 5. Chức năng chi tiết

Mỗi mục ghi màn hình/đường dẫn chính để tra mã. "Đợt" là đợt phát triển trong `docs/status.md`.

### 5.1 Thiết lập lần đầu (Đợt 17)
- Năm bước có thanh tiến trình: **Chào mừng** (chọn "Máy chủ của tôi" / "Được bạn bè mời") → **Địa chỉ
  máy chủ** (nhập IP LAN, Tailscale hoặc HTTPS, bấm "Kiểm tra kết nối") → **Đăng nhập/Đăng ký** → **AI soạn
  thẻ bằng cách nào?** → **Môn học đầu tiên** → tab Hôm nay. (`client/app/welcome.tsx`, `setup-ai.tsx`,
  `courses/new.tsx?onboarding=1`)
- Kiểm tra kết nối gọi `health/live` + `health/ready` và nói **bằng lời thường** việc cần làm: "Kiểm tra
  Tailscale đang bật trên cả iPhone và máy chủ", "iOS chặn HTTP tới tên miền đầy đủ, dùng https://",
  "Máy chủ đã trả lời nhưng cơ sở dữ liệu chưa sẵn sàng", "cùng mạng Wi-Fi"
  (`client/src/settings/connection-advice.ts`).
- Người dùng cũ không bị đưa vào thiết lập; bước AI và môn đầu bỏ qua được; "Xem lại hướng dẫn bắt đầu"
  trong Cài đặt.

### 5.2 Môn học
- Ba loại môn: **Đầy đủ** (`FULL`: tuần/chương, slide, chụp ảnh gắn slide, thẻ, gia sư), **Ảnh chụp phụ trợ**
  (`PHOTO_NOTES`: chụp vở/bảng, thẻ và gia sư dựa trên chữ trong ảnh), **Gia sư tự do** (`TUTOR_FREE`: chỉ học
  với gia sư theo mục tiêu tự gõ).
- Sắp xếp **theo tuần** (theo ngày học kỳ) hoặc **theo bài/chương** (tự thêm, đổi tên, sắp xếp; môn cũ chuyển
  được sang chương). Sửa/xoá môn, đặt **ngày thi**.
- **Chia sẻ môn** chỉ đọc cho thành viên cùng máy chủ (tài liệu + thẻ đã duyệt, không gồm ảnh chụp và buổi gia sư).

### 5.3 Tài liệu (PDF/PPTX)
- Chọn file → hàng đợi upload trên máy (thử lại, tạm dừng khi hết phiên) → máy chủ xử lý nền: PPTX → PDF
  (LibreOffice) → ảnh trang + chữ (Poppler, Sharp) → trạng thái `READY` kèm thumbnail.
- **Trang scan** không có lớp chữ được OCR bằng **Tesseract** (tiếng Việt); độ tin cậy thấp (< 50) thì dùng
  Claude trên máy chủ (nếu bật). Gắn nhãn **Slide giảng / Bài tập**.
- Xem slide toàn màn hình, tạo thẻ từ một slide (AI) hoặc tự viết thẻ cho slide.

### 5.4 Chụp bài và khớp slide
- Camera luôn gắn môn + tuần/chương hiện tại; ghi chú một dòng tuỳ chọn.
- **Đọc chữ**: mặc định **Apple Vision trên iPhone** (ảnh không rời máy, chạy offline); tuỳ chọn **máy chủ
  (Claude, model Haiku)**: ảnh chỉ nằm trong bộ nhớ một lượt, không lưu.
- **Khớp slide**: so chữ OCR với chữ slide, không phân biệt dấu tiếng Việt; nếu tuần hiện tại chỉ cho điểm
  thấp thì tìm cả môn ("Ở Chương 2"). Mức `HIGH/MEDIUM/LOW`, 1 gợi ý + 3 lựa chọn.
- **Người học luôn xác nhận** slide hoặc chọn "không gắn" — không bao giờ tự gắn (quyết định D-10).
  Xác nhận chạy được khi offline (outbox).

### 5.5 Thẻ ôn
- Bốn nguồn thẻ: **AI từ ảnh chụp**, **AI từ một slide**, **gia sư viết khi kết thúc buổi** (cho điểm yếu),
  **người học tự viết**.
- Thẻ AI luôn là **nháp** (`DRAFT`), có **trích đoạn nguồn** (`sourceQuote`); server kiểm trích dẫn có thật
  trong nguồn, đánh dấu nghi ngờ (`SUSPECT`), khử trùng. Người học **Giữ / Sửa / Bỏ** trong tab "Thẻ ôn";
  chỉ thẻ đã duyệt (`ACCEPTED`) vào lịch ôn; thẻ đã duyệt vẫn bỏ được sau này (giữ lịch sử ôn).
- Provider soạn thẻ: Apple Intelligence trên iPhone (miễn phí, chữ không rời máy) hoặc Private Cloud Compute
  (cần entitlement của Apple), khoá API riêng (Anthropic, OpenAI, Gemini, DeepSeek, OpenAI-compatible; khoá mã
  hoá AES-256-GCM, chỉ ghi không đọc lại, chặn SSRF), hoặc AI hệ thống của máy chủ.

### 5.6 Ôn tập
- Phiên ôn tối đa 10 thẻ: đọc câu hỏi → chọn **mức chắc chắn 1–5** → chờ tối thiểu 3 giây → lật thẻ → tự chấm
  **Nhớ / Mơ hồ / Quên** → xem nguồn (slide).
- Lịch giãn cách mặc định 1/3/7/14 ngày (tuỳ chỉnh được), sau đó nhân đôi tới 365 ngày; nhớ thì lên một bậc;
  mơ hồ thì ôn lại sau khoảng đầu (tụt một bậc nếu đã tự tin 4–5); quên thì về đầu, và nếu đã tự tin 4–5 thì quay
  lại sau 12 giờ (`client/src/domain/card-review.ts`). Lọc theo môn; **"Ôn trước hạn để luyện thi"** (không ghi vào lịch); dòng nhắc ngày thi và số thẻ
  chưa vững.
- **Offline-first**: lịch tính trên máy, ghi nhật ký + outbox SQLite, đồng bộ `POST /reviews/sync` khi có mạng.
  Nhắc ôn bằng thông báo cục bộ; widget iOS hiện số việc đến hạn.

### 5.7 Hôm nay (Đợt 17)
- **Việc tiếp theo** (một thẻ lớn, tính từ dữ liệu thật): thẻ đến hạn (kèm số phút ước tính) → thẻ nháp chờ
  duyệt → ảnh chưa gắn slide → chưa có môn → môn FULL chưa có tài liệu → buổi gia sư đang dở → "Chụp bài hôm nay".
- **Bắt đầu (n/5)**: tạo môn, tải tài liệu, chụp ảnh đầu, duyệt thẻ nháp, ôn lượt đầu — tự tích.
- **Lịch tháng**: ngày có ôn hoặc có chụp được đánh dấu (màu + chấm + nhãn trợ năng), lùi tháng trước.
- Bốn số liệu: thẻ đến hạn, đã ôn tuần này, tỉ lệ nhớ, chuỗi ngày học (nghỉ 1 ngày vẫn giữ chuỗi).
- Hiện ngay từ SQLite; phần cần máy chủ tải sau, mất mạng không chặn màn.

### 5.8 Hiệu suất học (Đợt 20)
- Chọn "Tất cả" hoặc từng môn. **Độ thuộc** (mới / đang học / vững — vững là đã nhớ ≥ 2 lần liền, khoảng ôn
  ≥ 7 ngày), **sẵn sàng thi** ("Thi sau 15 ngày · 24/25 thẻ chưa vững"), **tỉ lệ nhớ 8 tuần** (biểu đồ cột
  theo tuần), **tự đánh giá đúng** (calibration: mức chắc chắn khớp kết quả), **5 thẻ hay quên** trong 30 ngày.
- Theo môn: **tóm tắt gia sư** (số buổi, mức hiểu qua các buổi "2/5 → 4/5", điểm cần ôn, % lộ trình đã kiểm tra).
- Số liệu ôn tính trên máy (giữ lời hứa "lịch ôn chỉ trên thiết bị"); phần gia sư lấy từ máy chủ.

### 5.9 Gia sư AI
- Bắt đầu từ một tuần/chương (hoặc mục tiêu tự do). Các pha: **PROBE** (hỏi thăm dò mức hiện tại) →
  **PREFS** (hỏi mong muốn: độ sâu, kiểu câu hỏi) → **PLAN** (lập lộ trình) → **TEACH** (giảng, đặt câu hỏi,
  trích slide) → **DONE**.
- **Lộ trình dạng sơ đồ node** có phụ thuộc (DAG), mỗi node có trạng thái Chưa biết / Còn lung lay / Đã biết /
  Đã dạy / Đã kiểm tra; xem toàn màn hình, ghim trong chat; danh sách khái quát song song.
- **Trí nhớ theo môn**: mỗi buổi kết thúc ghi đánh giá (mức hiểu 1–5, điểm mạnh, điểm yếu, điểm cũ nhớ/quên);
  buổi mới nhận "hồ sơ người học" (5 buổi gần nhất, % lộ trình, kết quả ôn thẻ 30 ngày, thẻ hay quên) và mở đầu
  bằng 2–3 câu ôn điểm yếu cũ.
- Kết thúc: tổng kết, việc nên làm tiếp, và **thẻ nháp cho điểm cần ôn** (vào tab Thẻ ôn).
- Runtime: **Claude CLI** hoặc **Codex CLI** tự host, chủ máy chủ chọn mặc định ở `/admin`. **Quyền hai tầng**:
  chủ máy chủ mở cho thành viên, mỗi thành viên tự bật. Chạy trên máy chủ, không chạy trên iPhone, không dùng
  khoá API của người học. Giao diện gọi là "Claude Agent (server)".
- Cơ chế chi tiết, trí nhớ, cách cá nhân hoá và so sánh với việc chỉ dùng chat AI: **mục 6**.

### 5.10 Màn "AI" — một chỗ cho mọi việc AI làm (Đợt 18)
| Việc | Lựa chọn | Dữ liệu rời máy |
|---|---|---|
| Soạn thẻ ôn | Trên iPhone (Apple Intelligence) · AI của máy chủ · Khoá API của tôi | Trên iPhone: không; còn lại: chữ slide/OCR tới AI đã chọn |
| Đọc chữ trong ảnh | Trên iPhone (Apple Vision) · Máy chủ (Claude) | Máy chủ: ảnh tới máy chủ, đọc xong bỏ |
| Gia sư | Luôn trên máy chủ (Claude/Codex CLI), bật/tắt | Câu trả lời, mục tiêu, chữ slide tới CLI trên máy chủ |
| Đọc trang scan lúc tải tài liệu | Tesseract, rồi Claude máy chủ nếu bật | Ảnh trang trên máy chủ |

### 5.11 Web quản trị và vận hành (Đợt 21)
- `/admin` (HTML/JS tĩnh, CSP chặt): **Tổng quan** (sức khoẻ dịch vụ, *Quyền thành viên* gộp hai công tắc
  chia sẻ môn + gia sư, *Chi phí gia sư* 24 giờ/7/30 ngày theo runtime, dữ liệu, tiến trình nền) · **Người dùng**
  (môn, thẻ đã duyệt, lượt ôn 7/30 ngày, buổi gia sư và chi phí, hoạt động gần nhất, tìm kiếm) · **Gia sư AI**
  (runtime, đăng nhập CLI bằng mã thiết bị hoặc dán mã, đặt mặc định) · **Phiên gia sư** (phân trang, lọc trạng
  thái, xem sơ đồ lộ trình của từng buổi) · **Nhật ký** thao tác · **Dữ liệu** (duyệt/sửa/xoá bảng theo chính
  sách cột, có xác nhận xoá kèm danh sách cascade, sơ đồ quan hệ 17 bảng).
- Trợ năng web: tab thật, điều hướng bàn phím, viền focus, thông báo cho trình đọc màn hình, chữ 16px, nút
  ≥ 44px, không vỡ trên điện thoại.
- `/status` (HTML + JSON, cần token ở production). Sao lưu/khôi phục `pg_dump`, Caddy HTTPS, Tailscale.

### 5.12 Bảo mật và quyền riêng tư
- JWT access + refresh xoay vòng, rate limit, mọi truy vấn kiểm quyền sở hữu, xoá tài khoản (cascade dữ liệu +
  file). Khoá API mã hoá AES-256-GCM, không bao giờ trả lại; chặn SSRF với base URL tự khai.
- Ảnh chụp gốc chỉ ở iPhone; tới máy chủ/LLM chỉ chữ OCR và chữ slide; ghi chú người học không gửi tới LLM.
  Lịch ôn và tiến độ tính trên máy. Dữ liệu cache theo tài khoản bị xoá khi đổi tài khoản.
- Ảnh slide qua liên kết ký HMAC sống 300 giây. Cảnh báo rõ khi dùng DeepSeek (máy chủ đặt tại Trung Quốc) và khi
  dùng gói thuê bao cá nhân của nhà cung cấp AI để phục vụ người khác.

## 6. Gia sư AI: cơ chế, trí nhớ và khác biệt so với chỉ dùng chat AI

Mục này viết từ mã nguồn (`server/src/tutor/`, `server/src/ai/claude-cli/`, `server/src/ai/codex-cli/`,
`client/app/tutor/`). Mỗi khẳng định có chỗ tra ở cuối đoạn. Phân biệt rõ hai loại cơ chế: **máy chủ cưỡng chế**
(code từ chối lời gọi sai, có test) và **model được hướng dẫn** (viết trong prompt `server/src/tutor/prompts/*.md`,
model làm theo nhưng không có gì bảo đảm). Khi viết báo cáo, đừng gán loại thứ hai là "hệ thống đảm bảo".

### 6.1 Ý tưởng cốt lõi: model ngôn ngữ trong một khung sư phạm

Một ứng dụng chat AI (ChatGPT, Claude, Gemini…) là một ô hội thoại tự do: người học hỏi gì, model trả lời nấy,
model tự quyết dạy thế nào và không có gì kiểm tra nó đã dạy đúng tài liệu hay đã kiểm tra người học chưa.

Gia sư StudySnap đảo vai: **gia sư dẫn buổi học, người học trả lời**. Model không được viết thẳng cho người học;
mọi thứ người học thấy đi qua **9 công cụ** có schema chặt (`server/src/tutor/tool-schemas.ts`), và máy chủ kiểm
từng lời gọi trước khi chuyển tới app:

| Công cụ | Pha | Chờ người học | Máy chủ kiểm gì |
|---|---|---|---|
| `probe` | Thăm dò | Có | Đúng pha; câu trắc nghiệm phải có 2–5 lựa chọn |
| `probe_done` | Thăm dò → Điều kiện | Không | Tóm tắt `known` (đã biết) và `gaps` (lỗ hổng) |
| `ask_pref` | Điều kiện học | Có | Đúng pha; **tối đa 4 câu** |
| `prefs_done` | Điều kiện → Kế hoạch | Không | Thời lượng 5–240 phút, độ sâu `overview/standard/deep`, kiểu câu hỏi `choice/free/mixed`; lưu vào buổi |
| `plan_init` | Kế hoạch | Không | Phải có điều kiện học trước; **lộ trình là DAG**: 1–16 bước, khoá không trùng, phụ thuộc tồn tại, **không có vòng**, có bước mục tiêu |
| `explain` | Dạy | Không | Bước phải nằm trong kế hoạch; **mọi nguồn `slide:N`/`capture:N` phải có thật trong tài liệu buổi** |
| `quiz` (`predict`/`check`) | Dạy | Có | Bước phải có trong kế hoạch; **đáp án `answerKey` bị cắt khỏi dữ liệu gửi app**; đếm số câu `check` của từng bước |
| `mark_node` | Dạy | Không | Bước có trong kế hoạch; trạng thái Chưa biết / Lung lay / Đã biết / Đã dạy / Đã kiểm tra |
| `finish` | Kết thúc | Không | **Từ chối kết thúc nếu còn bước chưa "Đã biết" mà chưa có câu `check` nào** (trừ khi người học dừng); bắt buộc kèm đánh giá |

Thứ tự pha (thăm dò → điều kiện học → kế hoạch → dạy → xong) do hàm thuần `nextPhase` cưỡng chế
(`server/src/tutor/phases.ts`): gọi sai pha thì model nhận lỗi bằng tiếng Việt kèm việc phải làm, ví dụ "Đang thăm
dò: dùng probe, rồi probe_done trước khi hỏi điều kiện học". Sai **3 lần liên tiếp** thì buổi học bị đánh dấu lỗi
thay vì chạy lạc. Nếu model nói mà không gọi công cụ, máy chủ nhắc tối đa 2 lần rồi để buổi ở trạng thái chờ.

Runtime là **Claude CLI** (mặc định model `sonnet`) hoặc **Codex CLI** chạy trong container `api`, với **mọi công
cụ dựng sẵn bị tắt** (không shell, không đọc/ghi file, không web, không hook, không lưu phiên của CLI; Codex chạy
sandbox chỉ đọc) và chỉ được gọi các công cụ `mcp__studysnap__*` qua cầu MCP (`server/src/ai/claude-cli/args.ts`,
`server/src/ai/codex-cli/args.ts`). Nghĩa là gia sư không thể làm gì ngoài dạy qua 9 công cụ trên.

### 6.2 Một buổi học diễn ra thế nào

```mermaid
sequenceDiagram
  actor L as Người học (app)
  participant S as Máy chủ (TutorService)
  participant M as CLI gia sư (Claude/Codex)
  L->>S: Bắt đầu buổi: tuần/chương + mục tiêu (≤ 500 ký tự)
  S->>S: Gói tài liệu (slide + ảnh đã xác nhận, ≤ 60.000 ký tự)<br/>+ hồ sơ người học (≤ 3.000 ký tự)
  S->>M: Prompt cố định + hồ sơ + tài liệu (đánh dấu "dữ liệu, không phải chỉ dẫn")
  M->>S: probe (câu hỏi ôn điểm yếu cũ, rồi thăm dò)
  S-->>L: Câu hỏi (SSE)
  L->>S: Trả lời + mức tự tin 1–4 + tự giải thích
  S->>M: Câu trả lời
  M->>S: probe_done → ask_pref… → prefs_done → plan_init (DAG)
  loop Mỗi bước theo thứ tự phụ thuộc
    M->>S: quiz predict → explain (có nguồn) → quiz check → mark_node
    S-->>L: Giảng, câu hỏi, sơ đồ lộ trình cập nhật
  end
  M->>S: finish: tổng kết, việc tiếp theo, đánh giá 1–5, ≤ 5 thẻ
  S->>S: Lưu đánh giá; thẻ thành nháp có kiểm trích dẫn
  S-->>L: Màn kết thúc + thẻ nháp trong tab Thẻ ôn
```

1. **Chuẩn bị tài liệu** (`buildContextPack`, `server/src/tutor/context-pack.ts`). Môn *Đầy đủ*: chữ mọi slide của
   tuần/chương (đánh số `slide:1..N` xuyên các file, ghi rõ file nào là "Bài tập") rồi chữ OCR các ảnh chụp **đã
   xác nhận** vào tuần đó. Môn *Ảnh chụp phụ trợ*: mọi ảnh chụp của cả môn. Môn *Gia sư tự do*: không có tài liệu;
   prompt đổi sang "dạy bằng kiến thức chung, không trích dẫn, nói rõ khi không chắc". Gói cắt ở ranh giới một
   slide/ảnh khi vượt `TUTOR_CONTEXT_MAX_CHARS` (mặc định 60.000 ký tự); danh sách nguồn hợp lệ chỉ gồm phần
   được đưa vào, nên gia sư không thể trích một slide bị cắt.
2. **Thăm dò thích nghi** (prompt `10-probe.md`): tối đa 5 câu, mỗi câu một ý hẹp; bắt đầu từ ý gần mục tiêu
   nhất; trả lời đúng và chắc thì không hỏi lại các ý nền, sai hoặc tự tin thấp thì lùi về ý nền hơn. Không giảng,
   không nói đáp án trong pha này.
3. **Hỏi điều kiện học** (`15-prefs.md`): thời lượng, độ sâu, thi hay hiểu, kiểu câu hỏi; bỏ câu người học đã nói.
4. **Lập lộ trình** (`20-plan.md`): các bước từ chỗ người học đang đứng tới mục tiêu, số bước và số câu kiểm tra
   mỗi bước (`quizTarget` 1–3) vừa với thời lượng và độ sâu đã chọn; bước đã chắc khi thăm dò được bỏ qua hoặc
   đánh dấu "Đã biết". Lộ trình hiện thành sơ đồ node trên app.
5. **Dạy từng bước** (`30-teach.md`): cho đoán trước (`predict`, kích hoạt kiến thức cũ) → giảng ngắn, dựa trên
   điều người học vừa nói, một ví dụ, trích nguồn → câu `check` đòi vận dụng, không chỉ nhắc định nghĩa → nếu sai,
   tự tin thấp hoặc phần tự giải thích lộ hiểu nhầm: chỉ ra chỗ nhầm, **giảng lại theo cách khác**, kiểm tra lại;
   không đi tiếp khi nền chưa vững.
6. **Kết thúc**: gia sư gọi `finish` khi bước mục tiêu đạt "Đã kiểm tra", hoặc khi người học bấm dừng (máy chủ báo
   gia sư dừng ngay và cho **90 giây** để đánh giá phần đã học; quá hạn thì đóng buổi không có đánh giá).

**Câu trả lời của người học** không chỉ là đáp án: app cho chọn mức tự tin **Đoán / Hơi chắc / Khá chắc / Chắc
chắn** và gõ phần **tự giải thích** (tối đa 4.000 ký tự mỗi phần, `TutorAnswerDto`). Prompt yêu cầu gia sư đọc kỹ
phần này vì nó cho biết người học nghĩ gì, không chỉ đúng hay sai. Đây là điểm sư phạm khác với chat: "đúng nhưng
đoán bừa" và "sai vì hiểu nhầm X" được xử lý khác nhau.

**Bền bỉ**: mọi sự kiện của buổi (câu hỏi, câu trả lời, lời giảng, đổi pha, lỗi) được lưu vào bảng `tutor_events`
theo số thứ tự. App mất mạng hay bị tắt thì mở lại và nhận tiếp từ sự kiện cuối đã thấy. Tiến trình CLI chết (quá
5 phút một lượt, rảnh 10 phút, máy chủ khởi động lại, lỗi) thì nút **Tiếp tục** dựng tiến trình mới và **phát lại
toàn bộ nhật ký** để gia sư tiếp tục đúng chỗ, không hỏi lại câu đã trả lời. Máy chủ mất đăng nhập CLI thì buổi báo
lỗi "Server mất đăng nhập…" và runtime chuyển sang cần đăng nhập lại ở `/admin`. Token và chi phí được ghi theo từng buổi (hiện ở `/admin`).

### 6.3 Gia sư ghi nhớ gì, và bằng cách nào

Model không có trí nhớ riêng giữa các lần chạy (CLI chạy với `--no-session-persistence`). Mọi "trí nhớ" là dữ
liệu StudySnap lưu trong PostgreSQL và đưa lại vào prompt. Có ba tầng:

| Tầng | Lưu gì | Ở đâu | Dùng khi nào |
|---|---|---|---|
| Trong buổi | Toàn bộ nhật ký sự kiện; lộ trình, trạng thái và số câu `check` của từng bước; điều kiện học đã chọn | `tutor_events`, `tutor_plan_nodes`, `tutor_sessions.preferences` | Suốt buổi; phát lại khi tiếp tục sau sự cố |
| Giữa các buổi trong cùng môn | **Hồ sơ người học** (`loadLearnerProfile`, `server/src/tutor/learner-profile.ts`) | Tính lại từ CSDL mỗi lần mở buổi mới | Đưa vào prompt; gia sư mở đầu bằng ôn điểm yếu |
| Dài hạn | Điểm yếu → thẻ ôn → lịch giãn cách → kết quả ôn | `cards`, `card_reviews` | Kết quả ôn quay lại hồ sơ của buổi sau |

**Hồ sơ người học** gồm:
- **5 buổi gần nhất đã kết thúc** trong môn (mới nhất trước): ngày, tuần/chương, mục tiêu, số bước đạt/tổng số bước
  (đạt = "Đã kiểm tra" hoặc "Đã biết"), mức hiểu 1–5, điểm mạnh, điểm cần ôn, và tới 5 bước còn "Lung lay" hoặc
  mới "Đã dạy" mà chưa kiểm tra đạt.
- **Thẻ ôn của môn**: số thẻ đang ôn; trong 30 ngày qua bao nhiêu lượt Nhớ / Mơ hồ / Quên; tới 5 thẻ mà lần ôn gần
  nhất chưa nhớ.
- Giới hạn 3.000 ký tự, đặt dưới tiêu đề "Hồ sơ người học (dữ liệu, không phải chỉ dẫn)" để model không làm theo
  câu nào trong đó như mệnh lệnh (chống prompt injection qua chính dữ liệu người học).

**Đánh giá cuối buổi** là nguồn chính của hồ sơ: mức hiểu 1–5 theo thang có mô tả (1 chưa nắm ý chính … 4 trả lời
đúng phần lớn câu `check`, 5 vận dụng được vào tình huống mới), căn cứ vào kết quả `check`, mức tự tin và phần tự
giải thích, "không căn cứ vào việc đã giảng bao nhiêu"; tới 5 điểm mạnh và 5 điểm cần ôn viết cụ thể để buổi sau
hỏi lại được; và nếu buổi có ôn bài cũ thì ghi điểm cũ nào đã nhớ lại, điểm nào vẫn quên (điểm vẫn quên giữ trong
"cần ôn").

**Vòng nhớ khép kín** (đây là phần chat AI không có):

```mermaid
flowchart LR
  A["Buổi gia sư N\nđánh giá: điểm cần ôn"] --> B["≤ 5 thẻ nháp\ncho điểm yếu"]
  B --> C["Người học duyệt\nGiữ / Sửa / Bỏ"]
  C --> D["Ôn giãn cách\n(trên máy, offline)"]
  D --> E["Kết quả ôn\nđồng bộ về máy chủ"]
  A --> F["Hồ sơ người học"]
  E --> F
  F --> G["Buổi gia sư N+1\nmở đầu 2–3 câu ôn điểm yếu cũ"]
  G --> A
```

Giới hạn của trí nhớ (viết vào báo cáo):
- Trí nhớ **theo môn**, không xuyên môn; gia sư không biết người học yếu gì ở môn khác.
- Chỉ nhớ **bản tóm tắt** (đánh giá, trạng thái bước), không nhớ lời giảng hay hội thoại của buổi cũ.
- Chỉ 5 buổi gần nhất đã kết thúc; buổi bỏ dở không có đánh giá nên không đóng góp điểm mạnh/yếu.
- Điều kiện học (thời lượng, độ sâu) lưu theo buổi, **không mang sang buổi sau**: mỗi buổi gia sư hỏi lại.
- Kết quả ôn chỉ vào hồ sơ khi app đã đồng bộ lên máy chủ; lượt ôn offline chưa đồng bộ thì gia sư chưa thấy.
- Gia sư không biết ngày thi của môn và không đọc lịch ôn sắp tới.
- Mức hiểu 1–5 là **model tự chấm**, chưa được đối chiếu với kết quả thi hay giáo viên.

### 6.4 Gia sư tối ưu nội dung giảng cho từng người như thế nào

| Cơ chế cá nhân hoá | Ai bảo đảm |
|---|---|
| Chỉ dạy trong tài liệu của tuần/chương (hoặc kiến thức nền cần để hiểu nó), trích `slide:N`/`capture:N` | Nguồn có thật: **máy chủ**. "Chỉ dạy trong tài liệu": prompt |
| Thăm dò thích nghi, bỏ ý nền đã chắc, lùi về ý nền khi sai | Prompt |
| Lộ trình bắt đầu từ chỗ người học đang đứng, bỏ bước đã biết | DAG hợp lệ: **máy chủ**. Chọn bước: prompt |
| Số bước, số câu kiểm tra, kiểu câu hỏi theo thời lượng/độ sâu/kiểu người học chọn | Prompt (máy chủ lưu và đếm `quizTarget`) |
| Không kết thúc khi còn bước chưa được kiểm tra | **Máy chủ** |
| Giảng lại theo cách khác khi sai, tự tin thấp hoặc tự giải thích lộ hiểu nhầm | Prompt |
| Mở đầu bằng 2–3 câu ôn điểm yếu cũ, ưu tiên điểm liên quan mục tiêu hôm nay; điểm cũ còn yếu đưa vào lộ trình | Dữ liệu hồ sơ: **máy chủ**. Chọn câu hỏi: prompt |
| Thẻ chỉ viết cho điểm yếu, không viết cho điều đã vững; mỗi thẻ một ý | Prompt |
| Trích dẫn trong thẻ phải khớp nguyên văn nguồn, thẻ trùng mặt trước với thẻ có sẵn của tuần bị bỏ, thẻ luôn là nháp | **Máy chủ** (`writeTutorCards`, dùng chung bộ kiểm `finalizeCards` với thẻ AI khác; trích dẫn không khớp bị đánh dấu `SUSPECT`) |
| Đáp án câu kiểm tra không lộ ra app trước khi người học trả lời | **Máy chủ** (`publicView`) |

### 6.5 Độ phủ của gia sư trong tiến trình học

| Giai đoạn học | Gia sư tham gia thế nào |
|---|---|
| Thu thập tài liệu (slide, ảnh chụp) | Gián tiếp: gia sư dạy từ đúng slide của tuần/chương và ảnh người học **đã xác nhận** gắn vào đó; tài liệu càng đầy đủ, buổi học càng bám bài |
| Hiểu bài mới | Trực tiếp: thăm dò → lộ trình → giảng → kiểm tra |
| Ghi nhớ | Viết thẻ nháp cho điểm yếu, đưa vào cùng lịch ôn giãn cách với thẻ khác |
| Ôn và tự kiểm tra | Kết quả ôn (thẻ hay quên) quay lại làm đầu vào cho buổi sau |
| Theo dõi tiến bộ | Màn **Hiệu suất học** theo môn: số buổi, mức hiểu qua các buổi ("2/5 → 4/5"), điểm cần ôn, % lộ trình đã kiểm tra; `/admin` xem lại sơ đồ lộ trình từng buổi |
| Quay lại sau gián đoạn | Màn **Hôm nay** nhắc "buổi gia sư đang dở"; buổi tiếp tục được sau sự cố |
| Trước thi | Người học tự mở buổi cho chương yếu (UC-07); gia sư **không** tự biết ngày thi |

Phần gia sư **không phủ**: không chạy khi offline (cần máy chủ); không tự chủ động mở buổi hay nhắc học (chỉ
"buổi đang dở"); không nhìn ảnh, chỉ đọc chữ OCR (công thức, hình vẽ, sơ đồ trong ảnh có thể mất); không chấm bài
nộp hay bài tập dài; không theo dõi xuyên môn.

### 6.6 So sánh với việc chỉ dùng chat AI để học và ôn

So sánh với cách dùng phổ biến: mở một ứng dụng chat AI chung, dán/tải slide lên, hỏi giải thích và nhờ ra câu
hỏi ôn. (So theo cách dùng điển hình, không theo số liệu của sản phẩm cụ thể; một số ứng dụng chat có chế độ học,
dự án hay bộ nhớ riêng, nên trong báo cáo hãy nêu đúng phiên bản đem ra so.)

| Khía cạnh | Chỉ dùng chat AI | Gia sư StudySnap |
|---|---|---|
| Ai dẫn buổi học | Người học phải biết hỏi gì, theo thứ tự nào | Gia sư dẫn: thăm dò → lộ trình → dạy → kiểm tra |
| Điểm xuất phát | Model giả định trình độ, thường giảng từ đầu | Thăm dò trước để tìm chỗ hiểu biết dừng lại |
| Nguồn kiến thức | Tri thức chung của model, hoặc file người học tự dán mỗi lần | Tự động lấy đúng slide + ảnh đã xác nhận của tuần/chương |
| Trích dẫn | Có thể bịa, không ai kiểm | Máy chủ từ chối nguồn không có trong tài liệu; trích dẫn trong thẻ được đối chiếu nguyên văn |
| Kiểm tra hiểu | Tuỳ người học có yêu cầu không; model dễ "khen" và đi tiếp | Mỗi bước có câu `check`; máy chủ không cho kết thúc khi còn bước chưa kiểm tra |
| Đáp án | Thường lộ ngay trong cùng câu trả lời | Đáp án ẩn với app, người học phải tự trả lời trước |
| Mức tự tin, tự giải thích | Không có cấu trúc | Mỗi câu trả lời kèm 4 nấc tự tin và phần tự giải thích; gia sư xử lý "đoán đúng" khác "hiểu đúng" |
| Tiến độ | Nằm rải rác trong lịch sử chat | Sơ đồ lộ trình với trạng thái từng bước, % đã kiểm tra |
| Trí nhớ giữa các buổi | Không có, hoặc bộ nhớ chung không gắn với môn và không có số liệu ôn | Hồ sơ theo môn: đánh giá 5 buổi gần nhất + kết quả ôn thẻ 30 ngày; buổi mới mở đầu bằng ôn điểm yếu |
| Sau buổi học | Hết hội thoại là hết; muốn ôn phải tự chép | Thẻ nháp cho điểm yếu → lịch ôn giãn cách offline → kết quả quay lại gia sư |
| Đo tiến bộ | Không có | Mức hiểu qua các buổi, tỉ lệ nhớ, thẻ hay quên, sẵn sàng thi (màn Hiệu suất học) |
| Dữ liệu | Tài liệu và lịch sử học nằm ở đám mây của nhà cung cấp chat | Nằm trên máy chủ tự host; chỉ chữ slide/OCR, câu trả lời gửi tới CLI của nhà cung cấp model |
| An toàn trước nội dung lạ trong tài liệu | Văn bản trong file có thể điều khiển model | Tài liệu và hồ sơ đánh dấu "dữ liệu, không phải chỉ dẫn"; model không có shell/file/web, chỉ 9 công cụ |

### 6.7 Điểm mạnh và điểm yếu so với chỉ dùng chat AI

**Điểm mạnh**
1. **Cấu trúc sư phạm có cưỡng chế:** thứ tự pha, lộ trình DAG, nguồn có thật và "phải kiểm tra trước khi kết thúc"
   là luật của máy chủ, không phụ thuộc người học biết cách ra lệnh cho AI.
2. **Bám tài liệu môn học** mà người học không phải dán lại; trích nguồn kiểm được, mở được slide gốc.
3. **Gợi nhớ chủ động trong buổi:** đoán trước, kiểm tra sau mỗi bước, đáp án ẩn; khác với đọc lời giảng thụ động.
4. **Siêu nhận thức:** mức tự tin và tự giải thích được thu có cấu trúc và dùng để chẩn đoán hiểu nhầm.
5. **Trí nhớ có mục đích:** nhớ điểm yếu theo môn kèm kết quả ôn thật, và dùng chúng để mở đầu buổi sau.
6. **Khép vòng với ôn giãn cách:** điểm yếu thành thẻ, thẻ vào lịch ôn, kết quả ôn quay lại gia sư.
7. **Tiến độ nhìn thấy được và đo được** (sơ đồ lộ trình, mức hiểu qua các buổi, màn Hiệu suất học).
8. **Riêng tư và chi phí do người tự host kiểm soát**; chủ máy chủ thấy chi phí từng buổi.
9. **Bền bỉ:** buổi học tiếp tục được sau mất mạng, tắt app hay khởi động lại máy chủ.

**Điểm yếu**
1. **Kém linh hoạt:** người học chỉ trả lời câu gia sư hỏi; **không có ô hỏi tự do** giữa buổi (muốn hỏi thêm phải
   viết vào câu trả lời hoặc phần tự giải thích). Chat AI hỏi gì cũng được, lúc nào cũng được.
2. **Phạm vi hẹp:** một buổi gắn với một tuần/chương và một mục tiêu; không trả lời câu hỏi xuyên môn, không tra
   cứu web, không viết code hay chạy thử.
3. **Chậm khởi động hơn:** phải qua thăm dò và hỏi điều kiện học trước khi được giảng; điều kiện học hỏi lại mỗi buổi.
   Với một câu hỏi nhanh, chat AI hiệu quả hơn.
4. **Chỉ đọc chữ:** không thấy ảnh, công thức hay hình vẽ như chat AI đa phương thức; chất lượng phụ thuộc OCR và
   bị cắt ở 60.000 ký tự tài liệu mỗi buổi.
5. **Cá nhân hoá phần lớn nằm ở prompt:** thăm dò thích nghi, giảng lại theo cách khác, chọn điểm ôn là model được
   hướng dẫn, không được bảo đảm; mức hiểu 1–5 do model tự chấm.
6. **Cần máy chủ và CLI đã đăng nhập:** không offline, phụ thuộc nhà cung cấp Claude/Codex; dùng gói thuê bao cá nhân
   cho người khác có rủi ro điều khoản (mục 9).
7. **Chưa có số đo:** chưa có bằng chứng thực nghiệm rằng học với gia sư tốt hơn học bằng chat AI; chưa đo chất
   lượng giảng, độ đúng của đánh giá 1–5 hay tỉ lệ thẻ gia sư được giữ. Đề xuất đo ở mục 12.

**Trạng thái kiểm chứng của mục này** (theo `docs/status.md`): luật pha, kiểm DAG, kiểm nguồn, chặn kết thúc, hồ sơ
người học, thẻ từ gia sư và ẩn đáp án **có code và test tự động** (`server/src/tutor/*.test.ts`). Buổi học thật với
Claude CLI, gồm mở đầu bằng ôn điểm yếu của buổi trước, **đã chạy thật** (Đợt 11). Hiệu quả học tập, chất lượng
giảng và mức độ cá nhân hoá thực tế **chưa kiểm chứng**.

## 7. Luồng sử dụng thực tế (use case)

Mỗi use case: tác nhân, tiền điều kiện, luồng chính, luồng phụ/ngoại lệ, kết quả, giá trị học tập.

### UC-01 — Chủ máy chủ dựng StudySnap tại nhà
- **Tác nhân:** Lan (chủ máy chủ). **Tiền điều kiện:** MacBook có Docker; iPhone và Mac cùng cài Tailscale.
- **Luồng chính:** chạy stack Docker (API, worker, PostgreSQL, Redis, MinIO) → mở `/admin`, đăng nhập bằng email
  quản trị → tab Gia sư AI: đăng nhập Claude CLI bằng mã thiết bị, đặt làm mặc định → (tuỳ chọn) chạy
  `scripts/tailscale-https.sh` để có `https://<máy>.ts.net/v1` → cài IPA lên iPhone.
- **Ngoại lệ:** CLI chưa đăng nhập → tab Gia sư AI báo "Chưa đăng nhập", gia sư bị khoá với lời giải thích.
- **Kết quả:** máy chủ sẵn sàng, người học trong nhà và qua Tailscale đều vào được.

### UC-02 — Lần mở app đầu tiên
```mermaid
flowchart LR
  A[Mở app] --> B{Bạn dùng máy chủ nào?}
  B -- Máy chủ của tôi --> C[Nhập địa chỉ\nLAN / Tailscale / HTTPS]
  B -- Được bạn bè mời --> D{Bản build có\nđịa chỉ sẵn?}
  D -- Có --> E[Đăng nhập / Đăng ký]
  D -- Không --> C
  C --> K{Kiểm tra kết nối}
  K -- Được --> E
  K -- Lỗi --> L[Lời khuyên: bật Tailscale,\ndùng https, cùng Wi-Fi...] --> C
  E --> F[Chọn cách AI soạn thẻ\nTrên iPhone / Máy chủ / Khoá API]
  F --> G[Tạo môn đầu tiên\nhoặc Bỏ qua]
  G --> H[Tab Hôm nay]
```
- **Giá trị:** người không rành kỹ thuật vẫn tự kết nối máy chủ; app nói rõ lỗi nằm ở đâu thay vì "Network error".

### UC-03 — Chuẩn bị môn học đầu kỳ
- Lan tạo *Giải tích 3* (Đầy đủ, theo chương), đặt ngày thi 20/12, tải 5 file PDF slide. Máy chủ xử lý nền;
  trang scan được OCR. Tab Hôm nay chuyển "Việc tiếp theo" từ "Môn chưa có tài liệu" sang việc khác.
- **Ngoại lệ:** file lỗi → deck `FAILED`, thử lại; mất mạng → upload chờ trong hàng đợi.

### UC-04 — Trên lớp: chụp bảng, gắn slide, có thẻ
```mermaid
sequenceDiagram
  actor Lan
  participant App as App (iPhone)
  participant API as Máy chủ
  participant W as Worker + AI
  Lan->>App: Chụp bảng (môn Giải tích 3, Chương 2)
  App->>App: Apple Vision đọc chữ (offline)
  App->>API: Gửi chữ OCR (không gửi ảnh)
  API-->>App: Gợi ý slide (MEDIUM, "Ở Chương 2", trang bài tập)
  Lan->>App: Xác nhận slide 14 (hoặc "không gắn")
  App->>API: Xác nhận (qua outbox nếu offline)
  API->>W: Sinh thẻ nháp từ chữ OCR + slide
  W-->>API: 1–3 thẻ có trích dẫn
  Lan->>App: Tab Thẻ ôn: Giữ / Sửa / Bỏ
```
- **Giá trị:** từ một tấm ảnh ra thẻ ôn có nguồn trong vài chạm; người học vẫn là người quyết định cuối cùng.
- Nếu Lan chọn soạn thẻ "Trên iPhone", bước sinh thẻ chạy trên iPhone (Apple Intelligence) và chỉ gửi thẻ nháp lên.

### UC-05 — Ôn mỗi ngày trên xe buýt (offline)
- Thông báo nhắc → Hôm nay: "12 thẻ đến hạn ôn · Khoảng 6 phút" → Ôn ngay → với mỗi thẻ: chọn độ chắc chắn,
  lật, tự chấm → lịch giãn cách cập nhật ngay trên máy → về nhà có mạng thì outbox đồng bộ.
- **Giá trị:** gợi nhớ chủ động + giãn cách + tự đánh giá; không cần mạng.

### UC-06 — Học với gia sư AI
```mermaid
stateDiagram-v2
  [*] --> PROBE: Bắt đầu buổi (tuần/chương hoặc mục tiêu)
  PROBE --> PREFS: Câu hỏi thăm dò + ôn điểm yếu cũ
  PREFS --> PLAN: Độ sâu, kiểu câu hỏi
  PLAN --> TEACH: Lộ trình sơ đồ node
  TEACH --> TEACH: Giảng, hỏi, đánh dấu node
  TEACH --> DONE: Gia sư kết thúc hoặc người học bấm kết thúc
  DONE --> [*]: Đánh giá 1–5, điểm mạnh/yếu, thẻ nháp cho chỗ hổng
```
- Buổi sau, gia sư mở đầu bằng câu hỏi đúng vào điểm yếu buổi trước (đã chạy thật với Claude, Đợt 11).
- **Giá trị:** cá nhân hoá theo lịch sử học, bám tài liệu môn, khép vòng với hệ thống thẻ ôn.

### UC-07 — Hai tuần trước thi
- Lan mở **Hiệu suất học → Giải tích 3**: "Thi sau 15 ngày · 24/25 thẻ chưa vững", tỉ lệ nhớ 8 tuần, 5 thẻ hay
  quên, gia sư "mức hiểu 2/5 → 4/5, cần ôn: Tích phân bội". Lan dùng **Ôn trước hạn để luyện thi** theo môn và mở
  một buổi gia sư cho chương yếu.
- **Giá trị:** siêu nhận thức (metacognition): người học thấy mình đang ở đâu và nên dồn sức vào đâu.

### UC-08 — Bạn cùng nhóm dùng chung máy chủ
- Minh nhận địa chỉ máy chủ từ Lan, chọn "Được bạn bè mời", đăng ký. Lan bật **Quyền thành viên → gia sư** ở
  `/admin`; Minh tự bật gia sư trong app. Lan chia sẻ môn *Giải tích 3*; Minh xem tài liệu và thẻ đã duyệt (chỉ đọc).
- `/admin` cảnh báo nếu runtime đang dùng **gói thuê bao cá nhân** cho người khác (rủi ro điều khoản nhà cung cấp).

### UC-09 — Chủ máy chủ vận hành
- Tab **Tổng quan**: sức khoẻ, chi phí gia sư 30 ngày ($0.51 cho 3 buổi trong dữ liệu thử), tiến trình nền.
  **Người dùng**: ai đang học, ai không hoạt động hơn 30 ngày. **Nhật ký**: ai đổi quyền, ai xoá dữ liệu.
  **Dữ liệu**: sửa một dòng lỗi có xác nhận.

### Một tuần của Lan (tóm tắt minh hoạ)
| Ngày | Việc | Tính năng dùng |
|---|---|---|
| T2 | Lên lớp, chụp 4 ảnh bảng, gắn slide | Chụp, OCR, khớp slide, thẻ nháp |
| T2 tối | Duyệt 7 thẻ nháp, giữ 5 | Thẻ ôn |
| T3–CN | Ôn 5–10 phút/ngày trên xe buýt | Hôm nay, Ôn tập offline, nhắc ôn |
| T5 | Buổi gia sư 25 phút cho chương khó | Gia sư, lộ trình node, thẻ từ gia sư |
| CN | Xem tiến bộ, đặt mục tiêu tuần sau | Hiệu suất học, lịch tháng |

## 8. Điểm mạnh (góc nhìn sản phẩm edtech)

1. **Dựa trên khoa học học tập:** ôn giãn cách, gợi nhớ chủ động (thẻ hỏi–đáp, tự chấm), siêu nhận thức (chọn
   mức chắc chắn trước khi lật, chỉ số "tự đánh giá đúng"), học có hướng dẫn (gia sư thăm dò → lộ trình → kiểm tra).
2. **Khép kín vòng học:** thu thập (slide, ảnh) → hiểu (gia sư) → ghi nhớ (thẻ, ôn) → đo (hiệu suất, sẵn sàng thi)
   → quay lại chỗ yếu (gia sư nhớ điểm yếu, viết thẻ cho chỗ hổng). Ít ứng dụng gộp cả bốn khâu.
3. **AI có trách nhiệm:** thẻ AI luôn là nháp có trích dẫn được kiểm; không tự gắn slide; gia sư đánh dấu hồ sơ
   người học là dữ liệu (chống prompt injection); người học là người quyết định.
4. **Riêng tư theo thiết kế:** ảnh không rời máy; AI miễn phí trên iPhone; lịch ôn trên máy; tự host nên dữ liệu
   nằm ở máy của người học/nhóm học; khoá API mã hoá, không đọc lại.
5. **Chi phí linh hoạt:** từ 0 đồng (Apple Intelligence, Apple Vision, Tesseract) tới khoá API riêng; chủ máy chủ
   thấy chi phí gia sư theo ngày/tuần/tháng.
6. **Offline-first:** ôn, xác nhận ảnh, upload đều chạy qua hàng đợi và đồng bộ sau.
7. **Giảm ma sát cho người mới:** thiết lập 5 bước, lời khuyên kết nối bằng lời thường, "Việc tiếp theo", danh
   sách "Bắt đầu", một màn AI giải thích rõ việc nào chạy ở đâu.
8. **Hỗ trợ tiếng Việt thực chất:** khớp slide không phân biệt dấu, OCR tiếng Việt cho trang scan, giao diện
   tiếng Việt (có bản tiếng Anh).
9. **Chất lượng kỹ thuật:** hợp đồng OpenAPI, 600+ test tự động, kiến trúc tách lớp (domain thuần có test),
   tài liệu vận hành và quy tắc cho agent, sơ đồ kiến trúc/ERD/luồng dữ liệu, rà soát trợ năng theo bộ quy tắc
   ui-ux-pro-max.
10. **Mở rộng được:** registry runtime gia sư (Claude/Codex, thêm runtime mới), cổng LLM với adapter nhiều provider,
    ba loại môn cho ba kiểu học.

## 9. Điểm yếu, thiếu sót, rủi ro (cần viết trung thực trong báo cáo)

**Phạm vi và nền tảng**
- Chỉ iPhone (iOS 16.4+); không có Android, không có web cho người học. AI trên máy cần iOS 26+ (Apple
  Intelligence) hoặc iOS 27 + entitlement (Private Cloud Compute, hiện chưa có).
- Cần tự host: người học phải có máy chạy Docker hoặc nhờ người có; ngưỡng kỹ thuật cao hơn ứng dụng đám mây.
  IPA chưa ký, phải tự ký/sideload; địa chỉ máy chủ mặc định gắn vào bản build (đổi được trong app).

**Chưa kiểm chứng / chưa đo**
- Chưa nghiệm thu trên iPhone thật cho phần lớn luồng (chủ yếu Simulator); chưa có người dùng thật, **chưa có số đo
  hiệu quả học tập** (tỉ lệ nhớ dài hạn, điểm thi), chưa đo tỉ lệ thẻ AI được giữ (Accept rate), độ chính xác khớp
  slide top-1/top-3, chất lượng giảng của gia sư.
- Nhiều mục "chờ UAT" trong ma trận FR (đổi tài khoản, offline → online với 2 thiết bị, thông báo, widget).

**Thiết kế còn đơn giản**
- Lịch ôn là bậc cố định 1/3/7/14 có điều chỉnh theo độ tự tin, chưa dùng thuật toán thích nghi (SM-2, FSRS).
- Thời gian học không được ghi cho từng lượt ôn; xu hướng hiệu suất chỉ tính lượt ôn có trên máy hiện tại (cài
  lại app thì mất lịch sử trên máy dù máy chủ vẫn giữ).
- Gợi ý "môn chưa có tài liệu" có thể sai với môn chưa mở tuần nào trên máy (đã ghi `shortcut:` trong code).
- Hoạt động người dùng ở `/admin` chỉ tính 30 ngày và nạp vào bộ nhớ (chưa tối ưu cho máy chủ lớn).

**Phụ thuộc và rủi ro**
- Gia sư phụ thuộc CLI của nhà cung cấp (Claude/Codex) và đăng nhập của chủ máy chủ; dùng **gói thuê bao cá nhân**
  để phục vụ người khác có thể **vi phạm điều khoản** nhà cung cấp (app cảnh báo, không chặn). Gia sư không dùng
  được khoá API của người học.
- Chi phí và độ trễ của LLM; chất lượng thẻ/gia sư phụ thuộc model; DeepSeek gửi dữ liệu sang Trung Quốc.
- Giao diện mới (Đợt 17–21) mới kiểm bằng ảnh chụp tự động và một phần thao tác tay; chưa kiểm với trình đọc màn
  hình thật.

**Chức năng hoãn (DEFERRED) trong ma trận yêu cầu**
- Đánh dấu/ghi chú vùng trên ảnh (FR-05), highlight (FR-07), chuỗi provider dự phòng (FR-12), thống kê quota/usage
  AI theo người (FR-13 một phần), gói môn học xuất/nhập (FR-18/19), chuyển dữ liệu Photo v1 (FR-21).

**Lỗi đã biết (xem `docs/status.md` mục 5)**
- Một test gia sư phụ thuộc thời gian thỉnh thoảng đỏ khi máy tải nặng; app có lần bị đăng xuất sau khi bị tắt
  giữa chừng (nghi xoay refresh token); vài lỗi nhỏ của tiến trình gia sư (M1–M15) đang hoãn.

## 10. Số liệu kỹ thuật (05/12/2026)

| Mục | Giá trị |
|---|---|
| Thời gian phát triển | 12/10/2026 → 05/12/2026, 21 đợt, 170 commit |
| Test tự động | Server 401, client 201 (đều pass); typecheck toàn repo pass |
| API | 74 đường dẫn trong `contracts/openapi.yaml`, phản hồi `{ data, traceId }` |
| Cơ sở dữ liệu | 17 bảng PostgreSQL, 19 migration |
| App | 26 màn hình (Expo Router), 5 tab, tiếng Việt + tiếng Anh |
| Đồ thị mã nguồn | 451 file, 3.140 node, 6.979 cạnh |
| Quyết định sản phẩm | 15 quyết định D-xx trong `docs/architecture.md` §1.2 |

## 11. Lịch sử phát triển (rút gọn)

| Đợt | Nội dung chính |
|---|---|
| v1 (đến 23/10) | Hướng chụp ảnh trước, ôn ảnh, widget, nhóm/chia sẻ ảnh (sau đó thay) |
| 0–2 (30–31/10) | Kế hoạch MVP, sửa lỗi rà soát, Course/Week/Deck/Slide, Capture + Vision OCR, xác nhận slide |
| 3 | Thẻ AI + BYOK, khoá mã hoá, SSRF guard, Draft inbox, tab bar |
| 4–6 | Ôn thẻ offline-first, Apple Intelligence trên máy/PCC, DeepSeek |
| 7–10 | Gia sư AI qua CLI, lộ trình node, quyền hai tầng, nhiều runtime (Claude/Codex), `/admin` |
| 8–8.2 | Chia sẻ môn trong máy chủ thay cho nhóm/chia sẻ ảnh |
| 11 | Gia sư tự đánh giá và nhớ điểm yếu; môn theo chương |
| 12 | Khớp slide không dấu, tìm ngoài tuần, nhãn bài tập, OCR trang scan (Tesseract + Claude) |
| 13 | Bỏ thẻ đã duyệt, tiến độ ôn từ nhật ký trên máy |
| 14–15 | Gia sư viết thẻ, thẻ từ slide/tự viết; ôn theo môn, ngày thi, ôn trước hạn |
| 16 | Ảnh qua API, Tailscale/HTTPS |
| 17 | Thiết lập lần đầu, tab Hôm nay, lịch tháng |
| 18 | Một màn "AI" cho mọi việc AI làm; OCR máy chủ không cần bật gia sư |
| 19 | Sửa UI/UX nhanh theo ui-ux-pro-max (vùng chạm, icon, nhãn, tên tab) |
| 20 | Màn Hiệu suất học |
| 21 | Web quản trị: người dùng, chi phí, nhật ký, trợ năng |

(Số hiệu đợt 4–10 gộp; chi tiết từng đợt ở `docs/status.md` mục 4.)

## 12. Gợi ý khi viết báo cáo đồ án

- **Chương bài toán và cơ sở lý thuyết:** spacing effect, testing effect, metacognition/calibration, intelligent
  tutoring systems, privacy-by-design, offline-first; đặt StudySnap cạnh Anki, Quizlet, các trợ lý ghi chú/AI học
  tập (chỉ so sánh theo tính năng công khai, không khẳng định số liệu của sản phẩm khác).
- **Chương phân tích thiết kế:** use case mục 7, quyết định D-xx (vì sao không tự gắn slide, vì sao thẻ AI là nháp,
  vì sao tự host), ERD 17 bảng, sơ đồ kiến trúc và luồng dữ liệu (archify), hợp đồng OpenAPI.
- **Chương triển khai:** client offline-first (SQLite + outbox), worker ingest, cổng LLM nhiều provider, runtime gia
  sư qua CLI + MCP, bảo mật khoá và SSRF, web quản trị.
- **Chương kiểm thử:** test tự động (số liệu mục 10), kiểm chứng chạy thật theo `docs/status.md` (Docker, HTTP,
  Simulator, CLI thật), ảnh chụp màn hình; nói rõ phần chưa kiểm chứng.
- **Chương đánh giá (đề xuất nếu còn thời gian):** UAT 5–10 sinh viên trong 2 tuần; đo Accept rate thẻ AI, độ chính
  xác khớp slide top-1/top-3 trên tập ảnh thật (đã có script `match-eval`), tỉ lệ nhớ theo tuần, thời gian từ chụp
  tới có thẻ, mức hài lòng (SUS); so sánh nhóm có/không gia sư nếu được.
- **Chương hạn chế và hướng phát triển:** mục 9 + mục 6.7 + Android/web, FSRS, đồng bộ lịch sử ôn từ máy chủ, chấm điểm tự
  luận, cộng tác nhóm, triển khai một máy chủ chung cho lớp học với khoá API hợp lệ.

## 13. Phụ lục — bản đồ màn hình và mã nguồn

| Màn hình | Route | File chính |
|---|---|---|
| Chào mừng / máy chủ | `/welcome` | `client/app/welcome.tsx` |
| Đăng nhập | `/login` | `client/app/login.tsx` |
| AI soạn thẻ (thiết lập) | `/setup-ai` | `client/app/setup-ai.tsx` |
| Hôm nay | tab `today` | `client/app/(tabs)/today.tsx` |
| Môn học | tab `courses`, `/courses/[id]` | `client/app/(tabs)/courses.tsx`, `client/app/courses/` |
| Chụp | tab `capture`, `/captures/[id]` | `client/app/(tabs)/capture.tsx`, `client/app/captures/` |
| Thẻ ôn | tab `cards`, `/cards/new` | `client/app/(tabs)/cards.tsx`, `client/app/cards/new.tsx` |
| Ôn tập | tab `review` | `client/app/(tabs)/review.tsx` |
| Hiệu suất học | `/performance` | `client/app/performance.tsx` |
| AI | `/ai`, `/ai-provider` | `client/app/ai.tsx`, `client/app/ai-provider.tsx` |
| Gia sư | `/tutor/[id]`, `/tutor/plan/[id]` | `client/app/tutor/` |
| Cài đặt / Máy chủ | `/settings`, `/developer-settings` | `client/app/settings.tsx` |
| Web quản trị | `/admin` | `server/src/admin/web/assets/` |

Mô-đun server chính: `auth`, `courses`, `decks`, `slides`, `captures`, `cards` (thẻ, ôn), `ai` (cổng LLM, khoá,
runtime gia sư), `tutor`, `admin` (console, activity, db), `storage` (MinIO, media), `status`. Domain thuần phía
client (có test): `client/src/domain/` (`today`, `performance`, `review`, `exam`, `capture-match`, `tutor`…).

**Thuật ngữ:** *Course/Môn*, *Week/Tuần hoặc Chương*, *Deck/Tài liệu*, *Slide*, *Capture/Ảnh chụp*, *Card/Thẻ ôn*
(`DRAFT` nháp, `ACCEPTED` đã duyệt, `REJECTED` đã bỏ), *Review/Lượt ôn*, *Runtime* (CLI chạy gia sư), *BYOK* (khoá
API riêng của người học), *PCC* (Apple Private Cloud Compute), *outbox* (hàng đợi ghi trên máy chờ đồng bộ).
