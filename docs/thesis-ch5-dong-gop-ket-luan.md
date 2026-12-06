# Chương 5. Giải pháp đóng góp và kết luận (bản nháp), kèm Tóm tắt, Abstract, Danh mục thuật ngữ

Nguồn: `product-brief.md` mục 6, 8, 9, 10; `thesis-draft.md` 3.3–3.5, 5.4; mã nguồn. Theo mẫu HUST, mỗi đóng góp gồm ba
phần: dẫn dắt vấn đề, giải pháp, kết quả. Không lặp lại chi tiết đã có ở Chương 3–4, chỉ tham chiếu.

Nguyên tắc trung thực giữ nguyên từ bản nháp: phân biệt *máy chủ bảo đảm* (mã nguồn từ chối hành vi sai, có kiểm thử)
với *mô hình được hướng dẫn* (viết trong lời nhắc, không có gì bảo đảm).

---

Chương 4 đã trình bày thiết kế và kết quả xây dựng hệ thống. Chương 5 tập trung vào ba giải pháp mà đồ án coi là đóng
góp chính, mỗi giải pháp giải quyết một khoảng trống đã nêu ở Chương 1. Mục 5.1 trình bày gia sư AI trong khung sư phạm
do máy chủ kiểm soát. Mục 5.2 trình bày luồng gắn ảnh chụp trên lớp với slide bài giảng. Mục 5.3 trình bày lịch ôn có
tính đến mức tự tin. Hai mục cuối là kết luận và hướng phát triển.

## 5.1 Gia sư AI trong khung sư phạm do máy chủ kiểm soát

### 5.1.1 Đặt vấn đề

Dùng chatbot AI để học là cách làm phổ biến, nhưng chatbot là một ô hội thoại tự do: người học phải tự biết hỏi gì và
theo thứ tự nào, mô hình tự quyết cách dạy, và không có gì bảo đảm mô hình đã kiểm tra người học hay đã dạy đúng tài
liệu. Các chế độ học như ChatGPT Study Mode cải thiện điều này bằng lời nhắc hệ thống, nhưng người học có thể tắt chế độ
bất cứ lúc nào [23]. Nghiên cứu của Bastani và cộng sự [16] cho thấy AI không có rào chắn có thể làm giảm kết quả học,
và nghiên cứu về Khanmigo [17] cho thấy chỉ cung cấp gia sư thì người học ít dùng thực chất. Bài toán đặt ra là: làm
sao để một mô hình ngôn ngữ dạy theo một phương pháp sư phạm có kiểm chứng, bám đúng tài liệu của người học, và nhớ
được người học yếu ở đâu qua các buổi.

### 5.1.2 Giải pháp

Giải pháp đảo vai so với chatbot: **gia sư dẫn buổi học, người học trả lời**. Mô hình không được viết trực tiếp cho người
học; mọi nội dung người học thấy phải đi qua 9 công cụ có lược đồ chặt chẽ (mục 3.4.2), và máy chủ kiểm tra từng lời gọi
trước khi chuyển tới ứng dụng.

**Bảng 5.1** Những gì máy chủ bảo đảm trong một buổi gia sư

| Quy tắc | Cơ chế |
|---|---|
| Thứ tự pha thăm dò, sở thích, lộ trình, giảng, tổng kết | Hàm thuần `nextPhase` từ chối công cụ sai pha; sai 3 lần liên tiếp thì buổi bị đánh dấu lỗi |
| Lộ trình hợp lệ | Kiểm tra DAG: 1–16 bước, khoá không trùng, phụ thuộc tồn tại, không chu trình (mục 3.4.3) |
| Nguồn trích dẫn có thật | Mọi tham chiếu `slide:N` hoặc `capture:N` phải nằm trong gói tài liệu của buổi |
| Người học tự trả lời trước khi biết đáp án | Đáp án câu kiểm tra bị cắt khỏi dữ liệu gửi tới ứng dụng |
| Không kết thúc khi chưa kiểm tra | Từ chối `finish` khi còn bước chưa được kiểm tra, trừ khi người học chủ động dừng |
| Gia sư không làm gì ngoài dạy | Mọi công cụ có sẵn của công cụ dòng lệnh (chạy lệnh, đọc ghi tệp, web) bị tắt |
| Chống lời nhắc độc hại trong dữ liệu | Tài liệu và hồ sơ người học được đánh dấu "dữ liệu, không phải chỉ dẫn" |

Phương pháp dạy trong từng bước dựa trên cơ sở lý thuyết ở mục 1.3.4: người học đoán trước khi được giảng (pretesting
[15]), phần giảng có trích nguồn, sau đó là câu kiểm tra đòi vận dụng. Mỗi câu trả lời kèm bốn mức tự tin và phần tự
giải thích [14], để gia sư phân biệt "đúng nhưng đoán" với "sai vì hiểu nhầm". Khi người học sai, gia sư được hướng dẫn
giảng lại theo cách khác và không đi tiếp khi nền chưa vững. Các hành vi này nằm ở lời nhắc, tức là mô hình được hướng
dẫn chứ không được máy chủ bảo đảm.

**Trí nhớ của gia sư.** Mô hình không có trí nhớ riêng giữa các lần chạy; mọi "trí nhớ" là dữ liệu do hệ thống lưu và
đưa lại vào lời nhắc, theo ba tầng. Trong buổi, toàn bộ sự kiện được lưu theo số thứ tự, nên buổi học tiếp tục được sau
sự cố bằng cách phát lại. Giữa các buổi của cùng môn, hồ sơ người học gồm đánh giá của 5 buổi gần nhất và kết quả ôn thẻ
30 ngày được đưa vào buổi mới; gia sư mở đầu bằng 2–3 câu ôn điểm yếu cũ. Về dài hạn, điểm yếu trở thành thẻ ôn, thẻ vào
lịch ôn giãn cách, và kết quả ôn quay lại hồ sơ cho buổi sau. Đây là vòng khép kín mà chatbot không có.

`[Chèn sơ đồ: Hình 5.1 Vòng nhớ khép kín giữa gia sư và ôn tập — product-brief.md mục 6.3]`

### 5.1.3 Kết quả

Các quy tắc ở Bảng 5.1 có kiểm thử tự động trong `server/src/tutor/*.test.ts`. Hai buổi gia sư thật với Claude CLI đã
được chạy, trong đó buổi thứ hai mở đầu đúng bằng điểm yếu của buổi thứ nhất (TC-04). Kiến trúc cho phép thay mô hình
mà không sửa logic buổi học: cùng tập công cụ đang chạy với cả Claude và Codex.

Giới hạn được ghi nhận: người học không hỏi tự do được giữa buổi; gia sư chỉ đọc chữ, không nhìn ảnh; trí nhớ theo từng
môn và chỉ là bản tóm tắt; mức hiểu 1–5 do mô hình tự đánh giá và chưa được đối chiếu với kết quả thi. Hiệu quả học tập
so với chatbot chưa được đo.

## 5.2 Gắn ảnh chụp trên lớp với slide bài giảng

### 5.2.1 Đặt vấn đề

Khoảng trống thứ nhất ở mục 1.1 là ảnh chụp nằm lẫn trong thư viện ảnh, không gắn với bài học. Các ứng dụng ở mục 1.2.2
nhận tài liệu tải lên, nhưng không có luồng đưa một ảnh bảng chụp vội trên lớp về đúng vị trí trong bài giảng. Bài toán
có ba ràng buộc: ảnh gốc không nên rời máy, chữ nhận dạng từ ảnh thường thiếu dấu hoặc sai ký tự, và một lần gắn sai sẽ
làm mọi thẻ sinh ra từ ảnh đó sai nguồn.

### 5.2.2 Giải pháp

Giải pháp tách bài toán thành ba bước, mỗi bước đặt ở nơi phù hợp nhất:

1. **Nhận dạng chữ trên iPhone** bằng Apple Vision (mục 3.2), nên chỉ phần chữ được gửi đi.
2. **So khớp trên máy chủ** bằng tổ hợp ba độ đo cosine, độ phủ và Dice trên cặp từ (mục 3.3). Độ phủ có trọng số lớn
   nhất (0,5) vì ảnh chụp thường chỉ chứa một phần slide; Dice trên cặp từ bắt được cụm thuật ngữ. Điểm được tính cả khi
   giữ dấu và khi bỏ dấu tiếng Việt, rồi lấy điểm cao hơn, để chữ nhận dạng mất dấu vẫn khớp. Khi độ khớp trong tuần
   đang chọn thấp, máy chủ tìm trong toàn bộ môn học, vì người học thường chụp bài tập của chương trước.
3. **Người học xác nhận.** Hệ thống không bao giờ tự gắn; ứng dụng đưa một gợi ý cùng ba lựa chọn và mức tin cậy, để
   việc xác nhận chỉ mất một chạm. Thẻ được sinh sau khi có xác nhận, kèm trích đoạn nguồn mà máy chủ đối chiếu
   nguyên văn.

### 5.2.3 Kết quả

Thuật toán có kiểm thử tự động và đã chạy thật với trường hợp ảnh không dấu khớp ra đúng trang bài tập của một chương
khác (TC-06). Độ chính xác top-1 và top-3 trên ảnh thật chưa được đo. `[Cần số liệu: chạy script match-eval trên
khoảng 20 ảnh chụp thật, báo cáo top-1, top-3 và tỉ lệ người học phải chọn "Không gắn"]`

## 5.3 Lịch ôn có tính đến mức tự tin, chạy ngoại tuyến

### 5.3.1 Đặt vấn đề

Các ứng dụng thẻ ghi nhớ thường lập lịch chỉ dựa trên kết quả tự chấm. Theo mục 1.3.3, người học hay tự tin quá mức, và
lỗi sai khi tự tin là lỗi đáng sửa sớm nhất [11]. Đồng thời, việc ôn diễn ra trên xe buýt, trong giờ nghỉ, nơi thường
không có mạng.

### 5.3.2 Giải pháp

Trước khi lật thẻ, người học chọn mức tự tin từ 1 đến 5 và phải chờ ít nhất 3 giây, để buộc một lần tự nhớ thật. Mức tự
tin điều chỉnh lịch ôn (mục 3.5): thẻ bị quên khi người học đã tự tin từ 4 trở lên quay lại sau 12 giờ thay vì 1 ngày;
thẻ mơ hồ khi đã tự tin thì tụt một bậc. Ứng dụng tính chỉ số "tự đánh giá đúng", là tỉ lệ lượt ôn mà mức tự tin khớp
với kết quả, để người học thấy được mức hiệu chỉnh của mình theo thời gian. Toàn bộ thuật toán là hàm thuần chạy trên
máy, kết quả ghi vào SQLite và đồng bộ sau theo mẫu outbox có mã sự kiện chống trùng (mục 4.4.2).

### 5.3.3 Kết quả

Thuật toán có kiểm thử đơn vị ở các giá trị biên (Bảng 4.5). Màn Hôm nay và Hiệu suất học hiển thị đúng số liệu trên
Simulator (TC-02, TC-08). Hoạt động ngoại tuyến trên iPhone thật và hiệu quả của quy tắc 12 giờ đối với trí nhớ chưa được
kiểm chứng.

## 5.4 Kết luận

**So sánh với các sản phẩm tương tự.** So với Anki, StudySnap bỏ bước tự làm thẻ nhờ AI nhưng dùng thuật toán lập lịch
đơn giản hơn FSRS. So với Quizlet, RemNote và NotebookLM, StudySnap thêm luồng gắn ảnh chụp trên lớp với slide và giữ
dữ liệu trên máy chủ của người học, nhưng chỉ chạy trên iPhone và đòi hỏi tự vận hành máy chủ. So với chế độ học của
chatbot, gia sư StudySnap có khung sư phạm được bảo đảm bằng mã nguồn và khép vòng với ôn tập, đổi lại kém linh hoạt hơn.

**Những gì đã làm được.** Đồ án đã xây dựng một ứng dụng iPhone và một máy chủ tự vận hành bao phủ trọn vòng học: thu thập
nội dung trên lớp, chuyển thành thẻ ôn có nguồn, ôn theo lịch giãn cách khi không có mạng, học với gia sư AI cho phần khó,
và theo dõi tiến độ. Ba đóng góp chính là gia sư trong khung sư phạm do máy chủ kiểm soát, luồng gắn ảnh với slide, và
lịch ôn có tính đến mức tự tin. Hệ thống có khoảng 30.700 dòng mã, hơn 600 ca kiểm thử tự động và tài liệu vận hành.

**Những gì chưa làm được.** Ứng dụng chưa được kiểm thử đầy đủ trên iPhone thật và chưa có đánh giá với người dùng thật ở
quy mô đủ lớn; do đó đồ án chưa có số đo về hiệu quả học tập. Độ chính xác so khớp, tỉ lệ thẻ AI được giữ và chất lượng
giảng của gia sư chưa được đo. Một số chức năng trong yêu cầu ban đầu được hoãn, như đánh dấu vùng trên ảnh và xuất nhập
môn học. `[Cần số liệu: cập nhật đoạn này sau khi có kết quả mục 4.9]`

**Bài học kinh nghiệm.** `[Bạn tự viết: kiến thức và kỹ năng đã học được, ví dụ thiết kế dựa trên khoa học học tập, tích
hợp mô hình ngôn ngữ có kiểm soát, xây dựng ứng dụng ngoại tuyến, tự vận hành hạ tầng, tìm và tổng hợp tài liệu khoa học.
Mẫu yêu cầu tránh tính từ mạnh và giữ trung thực.]`

## 5.5 Hướng phát triển

**Hoàn thiện những gì đã có.** Kiểm thử trên iPhone thật và thực hiện đánh giá với người dùng như kịch bản ở mục 4.9; đo
độ chính xác so khớp và tỉ lệ thẻ được giữ; ký và phân phối ứng dụng qua TestFlight; kiểm thử với VoiceOver.

**Hướng mở rộng.**
- Thay biến thể Leitner bằng FSRS khi người học đã có đủ lịch sử ôn, giữ quy tắc điều chỉnh theo mức tự tin.
- Cho gia sư biết ngày thi và lịch ôn sắp tới để chủ động đề xuất buổi học; thêm ô hỏi tự do có kiểm soát trong buổi.
- Cho gia sư đọc được hình vẽ và công thức bằng mô hình đa phương thức, khi người học đồng ý gửi ảnh.
- Phiên bản Android và web, tận dụng mã React Native và hợp đồng OpenAPI sẵn có.
- Đồng bộ lịch sử ôn từ máy chủ về thiết bị để không mất số liệu khi cài lại ứng dụng.
- Nghiên cứu thực nghiệm có nhóm đối chứng để đo hiệu quả của vòng ôn tập và gia sư lên kết quả học tập.

---

# Phần đầu quyển (viết sau cùng)

## Tóm tắt nội dung đồ án (khoảng 300 chữ, theo trình tự mẫu yêu cầu)

Sinh viên thường dùng điện thoại chụp slide và bảng trên giảng đường, nhưng những bức ảnh này hiếm khi được xem lại:
chúng nằm lẫn trong thư viện ảnh, không gắn với môn học và không có cơ chế nhắc ôn. Các nghiên cứu về trí nhớ cho thấy
bản thân việc chụp ảnh không giúp ghi nhớ, trong khi tự kiểm tra và ôn giãn cách là hai kỹ thuật học tập hiệu quả nhất.
Các ứng dụng hiện có giải quyết từng phần riêng lẻ: ứng dụng thẻ ghi nhớ đòi hỏi người học tự làm thẻ, công cụ AI trên
tài liệu thiếu lịch ôn, còn chatbot học tập không có khung sư phạm bắt buộc và không nhớ người học yếu ở đâu.

Đồ án chọn hướng kết hợp khoa học học tập với mô hình ngôn ngữ lớn trong một kiến trúc local-first và máy chủ tự vận
hành, nhằm giữ tài liệu của người học trên thiết bị và trên máy chủ của chính nhóm học. Sản phẩm StudySnap gồm một ứng
dụng iPhone xây dựng bằng React Native và một máy chủ NestJS chạy bằng Docker. Ảnh chụp được nhận dạng chữ ngay trên
máy, so khớp với slide bài giảng để người học xác nhận, rồi được AI chuyển thành thẻ ôn nháp có trích dẫn nguồn. Thẻ được
ôn theo lịch giãn cách có tính đến mức tự tin của người học, kể cả khi không có mạng. Gia sư AI dạy theo các pha thăm dò,
lập lộ trình, giảng và kiểm tra do máy chủ kiểm soát, ghi nhớ điểm yếu theo từng môn và đưa chúng trở lại vòng ôn tập.

Đóng góp chính của đồ án gồm luồng gắn ảnh chụp với slide, gia sư AI trong khung sư phạm được bảo đảm bằng mã nguồn, và
lịch ôn có tính đến mức tự tin. Hệ thống đã được kiểm thử tự động và chạy thử trên trình mô phỏng iOS với máy chủ thật.
`[Cần số liệu: một câu về kết quả đánh giá với người dùng, khi có.]`

`[Kiểm tra số chữ khi dán vào Word; mẫu yêu cầu 200–350 chữ, viết thành đoạn văn, không gạch đầu dòng. Trang này cần
chữ ký của bạn.]`

## Abstract (tuỳ chọn)

Students routinely photograph lecture slides and whiteboards, yet these photos are rarely revisited: they sit in the
camera roll, detached from the course, with nothing prompting a review. Memory research shows that taking a photo does
not in itself aid retention, whereas practice testing and spaced repetition are among the most effective learning
techniques. Existing tools each address only part of the problem: flashcard apps require learners to write their own
cards, AI document assistants lack review scheduling, and AI chat tutors neither enforce a teaching structure nor
remember where a learner is weak.

This thesis combines learning science with large language models in a local-first architecture with a self-hosted
server, so that learners' materials stay on their own devices and their study group's server. The resulting product,
StudySnap, consists of an iPhone app built with React Native and a NestJS server deployed with Docker. Photos are
recognised on-device, matched against lecture slides for the learner to confirm, and turned into draft flashcards with
verified source quotes. Cards are reviewed on a confidence-aware spaced schedule that works offline. An AI tutor teaches
through server-enforced phases of probing, planning, teaching and checking, remembers each learner's weak points per
course, and feeds them back into the review loop.

The main contributions are the photo-to-slide matching flow, an AI tutor whose pedagogical structure is enforced in code,
and a confidence-aware review schedule. The system has been verified by automated tests and by end-to-end runs on the iOS
Simulator against a real server. `[Add one sentence on user evaluation results when available.]`

## Danh mục thuật ngữ và từ viết tắt

| Thuật ngữ | Ý nghĩa |
|---|---|
| AI | Trí tuệ nhân tạo (Artificial Intelligence) |
| API | Giao diện lập trình ứng dụng (Application Programming Interface) |
| BYOK | Người dùng tự cung cấp khoá API (Bring Your Own Key) |
| CLI | Giao diện dòng lệnh (Command-Line Interface) |
| DAG | Đồ thị có hướng không chu trình (Directed Acyclic Graph) |
| ERD | Biểu đồ thực thể liên kết (Entity-Relationship Diagram) |
| FSRS | Bộ lập lịch ôn giãn cách tự do (Free Spaced Repetition Scheduler) |
| HMAC | Mã xác thực thông điệp dựa trên hàm băm (Hash-based Message Authentication Code) |
| ITS | Hệ thống gia sư thông minh (Intelligent Tutoring System) |
| JWT | Mã thông báo web dạng JSON (JSON Web Token) |
| LLM | Mô hình ngôn ngữ lớn (Large Language Model) |
| MCP | Giao thức ngữ cảnh mô hình (Model Context Protocol) |
| OCR | Nhận dạng ký tự quang học (Optical Character Recognition) |
| SSE | Sự kiện gửi từ máy chủ (Server-Sent Events) |
| SSRF | Giả mạo yêu cầu phía máy chủ (Server-Side Request Forgery) |
| SUS | Thang đo tính dễ dùng của hệ thống (System Usability Scale) |
| UAT | Kiểm thử chấp nhận người dùng (User Acceptance Testing) |
| VPS | Máy chủ ảo riêng (Virtual Private Server) |
