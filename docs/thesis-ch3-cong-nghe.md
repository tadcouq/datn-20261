# Chương 3. Công nghệ sử dụng (bản nháp)

Nguồn: `thesis-draft.md` Chương 3, `architecture.md`, `deployment.md` và mã nguồn (phiên bản lấy từ `package.json`,
`docker-compose.production.yml` ngày 06/12/2026). Trích dẫn đánh số tiếp theo Chương 1 ([25] trở đi); danh mục ở cuối.

Theo mẫu HUST, mỗi công nghệ cần nêu: giải quyết yêu cầu nào ở Chương 2, các phương án thay thế, và lý do chọn.
Chương dài không quá 10 trang, nên phần nền tảng chung chỉ trình bày ngắn ở mục 3.1.

---

Chương 2 đã xác định các yêu cầu chức năng và phi chức năng của hệ thống, trong đó nổi bật là hoạt động ngoại tuyến,
bảo vệ quyền riêng tư và khả năng tự vận hành. Chương 3 trình bày các công nghệ được lựa chọn để đáp ứng những yêu cầu
đó. Mục 3.1 giới thiệu nền tảng phát triển ứng dụng và máy chủ. Các mục 3.2 đến 3.6 trình bày những công nghệ đặc thù:
nhận dạng chữ trong ảnh, so khớp ảnh với slide, tích hợp mô hình ngôn ngữ lớn, thuật toán lập lịch ôn tập và đồng bộ
ngoại tuyến. Mục 3.7 trình bày công nghệ triển khai.

## 3.1 Nền tảng phát triển

### 3.1.1 Ứng dụng di động: Expo và React Native

**Yêu cầu giải quyết.** Ứng dụng iPhone cần truy cập camera, thông báo cục bộ, widget, cơ sở dữ liệu trên máy, và gọi
được các API gốc của iOS như Vision và Apple Intelligence (NFR-01, NFR-02, NFR-03).

**Phương án thay thế.** (i) Swift và SwiftUI thuần; (ii) Flutter; (iii) React Native với Expo.

**Lựa chọn.** Ứng dụng dùng Expo SDK 57 với React Native 0.86 và TypeScript. Expo cung cấp sẵn các mô-đun camera,
thông báo, SQLite và widget, đồng thời cho phép viết mô-đun gốc bằng Swift khi cần; đồ án tự viết hai mô-đun như vậy
(`vision-ocr` và `apple-llm`). Ngôn ngữ TypeScript dùng chung với máy chủ giúp chia sẻ kiểu dữ liệu và hợp đồng API.
So với Swift thuần, cách này giữ được khả năng mở rộng sang Android về sau; so với Flutter, cách này dùng chung ngôn
ngữ với máy chủ.

### 3.1.2 Máy chủ: NestJS, PostgreSQL và Prisma

**Yêu cầu giải quyết.** Máy chủ cần cung cấp API có xác thực (NFR-05), lưu dữ liệu quan hệ giữa người dùng, môn học,
tài liệu, ảnh chụp, thẻ ôn và buổi gia sư, và đảm bảo quyền sở hữu ở mọi truy vấn.

**Phương án thay thế.** Express thuần, Fastify, hoặc dịch vụ backend có sẵn như Firebase và Supabase.

**Lựa chọn.** NestJS 11 tổ chức mã theo mô-đun, có sẵn cơ chế tiêm phụ thuộc, guard xác thực và kiểm tra dữ liệu đầu
vào. PostgreSQL 16 lưu 17 bảng dữ liệu, truy cập qua Prisma 6 với lược đồ khai báo và migration có phiên bản. Hợp đồng
API được mô tả bằng OpenAPI (74 đường dẫn). Các dịch vụ backend có sẵn bị loại vì dữ liệu sẽ nằm trên hạ tầng của nhà
cung cấp, trái với yêu cầu tự vận hành.

### 3.1.3 Xử lý nền và lưu trữ tệp: Redis, BullMQ và MinIO

**Yêu cầu giải quyết.** Xử lý tài liệu và sinh thẻ là tác vụ chậm, không được chặn ứng dụng (NFR-08).

**Lựa chọn.** Hàng đợi BullMQ trên Redis 7 đưa các tác vụ này sang một tiến trình xử lý riêng. Tệp tài liệu và ảnh
trang được lưu trong MinIO, một kho đối tượng tương thích S3 tự vận hành được. Phương án lưu tệp trực tiếp trên ổ đĩa
đơn giản hơn nhưng khó sao lưu và khó chuyển sang dịch vụ lưu trữ đám mây khi cần.

**Bảng 3.1** Tổng hợp nền tảng phát triển

| Thành phần | Công nghệ, phiên bản | Vai trò |
|---|---|---|
| Ứng dụng | Expo SDK 57, React Native 0.86, React 19.2, Expo Router, expo-sqlite | Ứng dụng iPhone, dữ liệu trên máy |
| Ngôn ngữ | TypeScript 6.0 | Dùng chung cho ứng dụng và máy chủ |
| Máy chủ | NestJS 11, Prisma 6.19, PostgreSQL 16 | API `/v1`, 17 bảng dữ liệu |
| Việc nền | Redis 7.4, BullMQ 6 | Xử lý tài liệu, sinh thẻ |
| Lưu tệp | MinIO (tương thích S3) | Tài liệu, ảnh trang |
| Quản lý mã nguồn | pnpm 10.19 (monorepo) | Quản lý hai gói client và server |

## 3.2 Nhận dạng chữ trong ảnh (OCR)

**Yêu cầu giải quyết.** Ảnh chụp bảng hoặc slide cần được chuyển thành chữ để so khớp với slide và sinh thẻ, nhưng ảnh
gốc không được rời iPhone theo mặc định (NFR-03). Tài liệu dạng ảnh quét cũng cần có chữ để khớp.

**Phương án thay thế.** (i) OCR trên đám mây như Google Cloud Vision; (ii) mô hình ngôn ngữ đa phương thức đọc trực tiếp
ảnh; (iii) OCR trên thiết bị bằng Apple Vision; (iv) OCR mã nguồn mở Tesseract trên máy chủ.

**Lựa chọn.** Đồ án kết hợp ba cách theo vị trí dữ liệu:

- **Apple Vision trên iPhone** cho ảnh chụp. Framework Vision cung cấp yêu cầu nhận dạng chữ `VNRecognizeTextRequest`
  chạy hoàn toàn trên thiết bị, không cần mạng [25]. Ứng dụng ưu tiên tiếng Việt rồi tiếng Anh nếu thiết bị hỗ trợ,
  và bật sửa lỗi ngôn ngữ. Nhờ vậy, chỉ phần chữ được gửi lên máy chủ. `[Cần kiểm tra: phiên bản iOS đầu tiên hỗ trợ
  tiếng Việt trong Vision, trong tài liệu Apple Developer]`
- **Tesseract trên máy chủ** cho trang PDF dạng ảnh quét khi tải tài liệu, với dữ liệu ngôn ngữ tiếng Việt và tiếng
  Anh [26]. Khi độ tin cậy thấp hoặc đọc được quá ít chữ, máy chủ có thể nhờ một mô hình ngôn ngữ đọc lại nếu chủ máy
  chủ bật tính năng này.
- **OCR trên máy chủ bằng mô hình ngôn ngữ** là lựa chọn chủ động của người học, dùng khi thiết bị không đọc tốt. Ảnh
  chỉ được giữ trong bộ nhớ trong một lượt xử lý và không được lưu.

OCR đám mây bị loại khỏi lựa chọn mặc định vì phải gửi ảnh ra ngoài.

## 3.3 So khớp ảnh chụp với slide

**Yêu cầu giải quyết.** Ảnh chụp cần được gắn với đúng slide để thẻ ôn có nguồn và để người học xem lại bài giảng
(UC-01). Chữ nhận dạng từ ảnh thường bị thiếu dấu hoặc sai ký tự.

**Phương án thay thế.** (i) So khớp ảnh với ảnh bằng đặc trưng thị giác hoặc vector nhúng hình ảnh; (ii) tìm kiếm ngữ
nghĩa bằng vector nhúng văn bản; (iii) so khớp từ vựng trên chữ đã nhận dạng.

**Lựa chọn.** Đồ án dùng so khớp từ vựng vì chạy nhanh, không cần mô hình hay dịch vụ ngoài, và giải thích được cho
người học. Chữ của ảnh và của slide được tách thành từ, rồi chấm điểm bằng tổ hợp ba độ đo: độ tương đồng cosine giữa
hai vector tần suất từ (trọng số 0,35), độ phủ là tỉ lệ từ của ảnh có trong slide (trọng số 0,5), và hệ số Dice trên
cặp hai từ liền nhau để bắt cụm từ (trọng số 0,15). Điểm được tính hai lần, một lần giữ dấu và một lần bỏ dấu tiếng
Việt kể cả chữ "đ", rồi lấy điểm cao hơn. Bốn slide điểm cao nhất được trả về với mức tin cậy cao (từ 0,75), trung
bình (từ 0,4) hoặc thấp. Chi tiết thuật toán và lý do thiết kế được trình bày ở Chương 5.

## 3.4 Tích hợp mô hình ngôn ngữ lớn

### 3.4.1 Sinh thẻ ôn qua nhiều nhà cung cấp

**Yêu cầu giải quyết.** Người học cần được chọn nơi AI chạy để cân bằng giữa chất lượng, chi phí và quyền riêng tư
(NFR-03, NFR-04).

**Lựa chọn.** Máy chủ định nghĩa một cổng giao tiếp chung cho mô hình ngôn ngữ, với các bộ chuyển đổi cho Anthropic,
OpenAI, các dịch vụ tương thích OpenAI, Gemini và DeepSeek. Người học có thể dùng AI do máy chủ cung cấp, dùng khoá
API riêng (bring your own key, BYOK), hoặc dùng Apple Intelligence chạy ngay trên iPhone qua framework Foundation
Models (iOS 26 trở lên) [27]. Đầu ra của mô hình được ràng buộc theo lược đồ JSON. Máy chủ kiểm tra trích đoạn nguồn
của mỗi thẻ có thật trong chữ nguồn, gắn cờ cảnh báo nếu không khớp, loại thẻ trùng, và luôn lưu thẻ ở trạng thái
nháp. Phương án chỉ dùng một nhà cung cấp đơn giản hơn nhưng buộc mọi người học gửi dữ liệu tới cùng một dịch vụ.

### 3.4.2 Gia sư qua công cụ dòng lệnh và Model Context Protocol

**Yêu cầu giải quyết.** Gia sư cần dạy theo một khung sư phạm cố định (UC-04), thay vì để mô hình tự do hội thoại.

**Phương án thay thế.** (i) Gọi API hội thoại và mô tả phương pháp dạy trong lời nhắc; (ii) dùng tính năng gọi hàm
(function calling) của từng nhà cung cấp; (iii) chạy công cụ dòng lệnh của mô hình và chỉ cấp cho nó các công cụ do hệ
thống định nghĩa qua Model Context Protocol.

**Lựa chọn.** Đồ án chọn phương án (iii). Gia sư chạy bằng công cụ dòng lệnh Claude hoặc Codex trên máy chủ, đăng nhập
bằng gói thuê bao của chủ máy chủ. Mọi công cụ có sẵn của công cụ dòng lệnh (chạy lệnh, đọc ghi tệp, truy cập web) bị
tắt. Mô hình chỉ gọi được 9 công cụ của StudySnap qua Model Context Protocol (MCP) [28]: `probe`, `probe_done`,
`ask_pref`, `prefs_done`, `plan_init`, `explain`, `quiz`, `mark_node` và `finish`. Máy chủ kiểm tra từng lời gọi, như
đúng pha, lộ trình hợp lệ, nguồn trích dẫn có thật, trước khi đẩy sự kiện tới ứng dụng qua Server-Sent Events. Nhờ vậy,
khung sư phạm được bảo đảm bằng mã nguồn chứ không chỉ bằng lời nhắc. MCP là giao thức mở, nên cùng một tập công cụ
dùng được với nhiều mô hình. Chi tiết được trình bày ở Chương 5.

### 3.4.3 Lộ trình học dạng đồ thị có hướng không chu trình

Lộ trình do gia sư lập là một đồ thị có hướng không chu trình (DAG) gồm 1 đến 16 bước, mỗi bước có thể phụ thuộc vào
các bước trước. Máy chủ kiểm tra khoá không trùng, phụ thuộc tồn tại và không có chu trình bằng duyệt theo chiều sâu:
một nút đang được thăm mà gặp lại nghĩa là có chu trình [29]. Ứng dụng vẽ lộ trình theo tầng, trong đó tầng của một
nút bằng độ dài đường phụ thuộc dài nhất dẫn tới nút đó.

## 3.5 Thuật toán lập lịch ôn tập

**Yêu cầu giải quyết.** Lịch ôn cần dựa trên hiệu ứng ôn giãn cách (mục 1.3.2), tính được ngay trên máy khi không có
mạng (NFR-01) và dễ giải thích cho người học.

**Phương án thay thế.** Hệ thống hộp của Leitner chia thẻ vào các hộp, thẻ nhớ được lên hộp có khoảng ôn dài hơn, thẻ
quên về hộp đầu [30]. Thuật toán SM-2 của SuperMemo tính khoảng ôn theo hệ số dễ được cập nhật từ điểm tự chấm 0–5
[31]. FSRS mô hình hoá xác suất nhớ bằng ba biến độ khó, độ ổn định và khả năng gợi nhớ, rồi tối ưu tham số trên lịch
sử ôn của từng người [19]; FSRS hiện được tích hợp trong Anki [18].

**Lựa chọn.** Đồ án dùng một biến thể của hệ thống Leitner có điều chỉnh theo mức tự tin:

- Bậc 0 đến 3 dùng các khoảng 1, 3, 7 và 14 ngày (người học tuỳ chỉnh được); từ bậc 4, khoảng ôn nhân đôi, tối đa
  365 ngày; bậc cao nhất là 10.
- Nhớ: thẻ lên một bậc.
- Mơ hồ: thẻ giữ bậc, hoặc tụt một bậc nếu người học đã chọn mức tự tin từ 4 trở lên; thẻ được ôn lại sau khoảng
  ôn đầu tiên (mặc định 1 ngày).
- Quên: thẻ về bậc 0; nếu người học đã tự tin từ 4 trở lên, thẻ quay lại sau 12 giờ thay vì 1 ngày, dựa trên hiệu ứng
  siêu sửa lỗi [11].

FSRS cho lịch chính xác hơn nhưng cần lịch sử ôn đủ dài để tối ưu tham số, trong khi người dùng mới chưa có dữ liệu.
Biến thể Leitner dễ giải thích và tính được hoàn toàn trên máy. Việc chuyển sang FSRS là một hướng phát triển.

## 3.6 Đồng bộ ngoại tuyến

**Yêu cầu giải quyết.** Ôn tập, xác nhận slide và tải tệp phải hoạt động khi không có mạng (NFR-01).

**Phương án thay thế.** (i) Ứng dụng chỉ chạy khi có mạng; (ii) cơ sở dữ liệu đồng bộ có sẵn như Firebase hoặc Realm;
(iii) cơ sở dữ liệu cục bộ kết hợp mẫu hàng đợi gửi đi (outbox).

**Lựa chọn.** Đồ án theo hướng phần mềm local-first, trong đó dữ liệu chính nằm trên thiết bị và đồng bộ khi có mạng
[32]. Mọi thao tác ghi khi không có mạng được lưu vào một bảng hàng đợi trong SQLite kèm khoá chống trùng
(idempotency key), rồi được gửi lại khi có mạng. Lịch ôn là dữ liệu của thiết bị; máy chủ nhận nhật ký ôn để gia sư
và trang quản trị sử dụng. Các cơ sở dữ liệu đồng bộ có sẵn bị loại vì phụ thuộc dịch vụ của bên thứ ba.

`[Chèn sơ đồ: luồng outbox, có thể lấy từ archify/studysnap-db-dataflow.html]`

Thông báo nhắc ôn là thông báo cục bộ do ứng dụng tự lập lịch, không cần máy chủ đẩy, nên vẫn hoạt động khi không có
mạng. Widget iOS hiển thị số thẻ đến hạn qua vùng dữ liệu dùng chung (App Group).

## 3.7 Triển khai và bảo mật

**Yêu cầu giải quyết.** Một nhóm sinh viên phải tự vận hành được máy chủ (NFR-11), truy cập được từ iPhone qua mạng
nội bộ hoặc từ xa, và bảo vệ được dữ liệu (NFR-04, NFR-05).

**Lựa chọn.** Toàn bộ máy chủ (API, tiến trình xử lý nền, PostgreSQL, Redis, MinIO) chạy bằng Docker Compose. HTTPS
được cấp tự động bởi máy chủ web Caddy khi có tên miền, hoặc qua Tailscale khi chạy tại nhà mà không mở cổng ra
Internet. Khoá API của người học được mã hoá bằng AES-256-GCM [33] và chỉ hiển thị 4 ký tự cuối; địa chỉ máy chủ tuỳ
chỉnh trỏ tới mạng nội bộ bị từ chối để chặn tấn công SSRF. Ảnh slide được phục vụ qua liên kết ký bằng HMAC có hiệu
lực 300 giây. So với thuê dịch vụ đám mây quản lý sẵn, cách này giữ dữ liệu trên máy của nhóm và có chi phí gần bằng
không, đổi lại chủ máy chủ phải tự sao lưu.

---

Chương này đã trình bày các công nghệ được sử dụng và lý do lựa chọn. Điểm chung của các lựa chọn là ưu tiên xử lý
trên thiết bị và trên máy chủ của chính người học: nhận dạng chữ bằng Apple Vision, lịch ôn tính trên máy, dữ liệu
đồng bộ theo mẫu outbox và máy chủ tự vận hành bằng Docker. Mô hình ngôn ngữ được tích hợp qua nhiều nhà cung cấp, và
gia sư được giới hạn trong một tập công cụ có kiểm soát qua MCP. Chương 4 sẽ trình bày cách các công nghệ này được tổ
chức thành kiến trúc và thiết kế chi tiết của hệ thống.

---

## Tài liệu tham khảo bổ sung cho Chương 3 (tiếp nối [1]–[24])

[25] Apple Inc., "Recognizing text in images," *Apple Developer Documentation*. [Online]. Available:
https://developer.apple.com/documentation/vision/recognizing-text-in-images `[Cần kiểm tra: đường dẫn và ngày truy cập]`

[26] R. Smith, "An overview of the Tesseract OCR engine," in *Proc. 9th Int. Conf. Document Analysis and Recognition
(ICDAR)*, vol. 2, 2007, pp. 629–633, doi: 10.1109/ICDAR.2007.4376991.

[27] Apple Inc., "Foundation Models," *Apple Developer Documentation*. [Online]. Available:
https://developer.apple.com/documentation/foundationmodels `[Cần kiểm tra: đường dẫn và ngày truy cập]`

[28] Model Context Protocol, "Specification." [Online]. Available: https://modelcontextprotocol.io/specification
`[Cần kiểm tra: phiên bản đặc tả tương ứng với @modelcontextprotocol/sdk 1.32]`

[29] T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, *Introduction to Algorithms*, 3rd ed. Cambridge, MA,
USA: MIT Press, 2009, sec. 22.3–22.4.

[30] S. Leitner, *So lernt man lernen*. Freiburg, Germany: Herder, 1972.

[31] P. A. Woźniak, "Optimization of learning," M.S. thesis, Univ. of Technology in Poznań, Poznań, Poland, 1990.
`[Cần kiểm tra: thông tin xuất bản]`

[32] M. Kleppmann, A. Wiggins, P. van Hardenberg, and M. McGranaghan, "Local-first software: You own your data, in
spite of the cloud," in *Proc. 2019 ACM SIGPLAN Int. Symp. New Ideas, New Paradigms, and Reflections on Programming
and Software (Onward!)*, 2019, pp. 154–178, doi: 10.1145/3359591.3359737.

[33] M. Dworkin, "Recommendation for block cipher modes of operation: Galois/Counter Mode (GCM) and GMAC," NIST,
Gaithersburg, MD, USA, Special Publication 800-38D, 2007, doi: 10.6028/NIST.SP.800-38D.
