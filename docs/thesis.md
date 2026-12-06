# StudySnap — Báo cáo đồ án tốt nghiệp (bản thống nhất)

Đề tài: Xây dựng ứng dụng di động hỗ trợ ghi lại và ôn tập nội dung trên giảng đường kết hợp chia sẻ trong vòng bạn học.
Sinh viên: Nguyễn Quốc Đạt · Ngành Công nghệ giáo dục · GVHD: TS. Vũ Đình Minh · Đại học Bách khoa Hà Nội.

File này là nguồn nội dung duy nhất của quyển báo cáo, thay cho `thesis-draft.md` và các file `thesis-ch*.md`. Trích dẫn
theo IEEE, đánh số theo thứ tự xuất hiện. Đánh dấu: `[Chèn ảnh]`, `[Chèn sơ đồ]`, `[Chèn wireframe]` là hình cần chèn;
`[Cần số liệu]` là số liệu khảo sát và đánh giá do tác giả bổ sung; `[Cần kiểm tra]` là thông tin cần xác nhận lại trước
khi nộp; `[Chủ dự án xác nhận]` là lựa chọn cần tác giả khẳng định. Sơ đồ ở dạng PlantUML, xuất ảnh tại plantuml.com.

# LỜI CẢM ƠN

`[Tác giả tự viết, 100–150 từ, tránh từ sáo rỗng.]`

# TÓM TẮT NỘI DUNG ĐỒ ÁN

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

# ABSTRACT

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

# DANH MỤC THUẬT NGỮ VÀ TỪ VIẾT TẮT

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

# CHƯƠNG 1. GIỚI THIỆU ĐỀ TÀI

## 1.1 Đặt vấn đề

Điện thoại thông minh đã trở thành một công cụ gắn liền với cuộc sống con người dù ở độ tuổi nào khi sự phổ biến của các thiết bị này có mức giá tiếp cận càng dễ để người dùng có thể tiếp cận. Trong học tập ở giảng đường đại học, điện thoại thông minh còn đóng vai trò như một công cụ lưu trữ hỗ trợ cho việc ghi chép cho người học chụp nhanh slide, bảng viết và tài liệu. Nhưng khi về tới nhà sau thời gian học thì thường bị bỏ quên, không lưu lại khi ảnh nằm lẫn trong thư viện ảnh cá nhân, không gắn với môn học và không có cơ chế quay lại. Từ đó kiến thức bị trôi, người học cũng nhanh quên. Từ thực tế đó có thể nhận ra một hiện tượng “3 không” hiển hiện: ba khoảng trống trong cách người học đang sử dụng ảnh bài giảng.

**Khoảng trống về việc quay lại nội dung.** Việc ghi lại diễn ra ngay tại lớp, nhưng việc xem lại không có thời điểm và lời nhắc cụ thể, nên thường bị trì hoãn hoặc bị bỏ qua.

**Khoảng trống về công cụ.** Các công cụ ôn tập hiện có thường yêu cầu người học tự tạo thẻ hoặc soạn lại nội dung, tốn nhiều công sức. Trong khi đó, ứng dụng ghi chú và thư viện ảnh không hỗ trợ ôn tập. Hai nhóm công cụ này tách rời nhau.

**Khoảng trống về thói quen.** Thao tác ghi lại phải gần như không tốn công thì mới dùng được trong lớp, còn việc ôn cần gắn với một thời điểm quen thuộc trong ngày. Các ứng dụng chia sẻ ảnh nhẹ trong vòng bạn bè nhỏ cho thấy một cách thiết kế thao tác tối giản và tạo động lực từ nhóm bạn, nhưng chưa được hướng tới mục đích học tập.

Ba khoảng trống trên cho thấy vấn đề không nằm ở việc thiếu công cụ ghi lại, mà ở việc nội dung đã ghi lại không được đưa vào một quy trình ôn tập có chủ đích. Nếu khoảng cách giữa "chụp trên lớp" và "ôn ở nhà" được rút ngắn, người học có thể tận dụng chính tư liệu mình đã có để ôn tập thường xuyên hơn, thay vì dồn việc ôn vào những ngày sát kỳ thi. Phần tiếp theo trình bày kết quả khảo sát người học và các ứng dụng hiện có để làm rõ khoảng trống này.

`[Chèn ảnh: Hình 1.1 Sinh viên sử dụng điện thoại chụp lại bài giảng trên giảng đường. Xin phép người trong ảnh, hoặc bỏ họ tên và mã số khỏi chú thích.]`

## 1.2 Khảo sát hiện trạng

### 1.2.1 Khảo sát người học

`[Cần số liệu: mô tả phương pháp khảo sát — hình thức (Google Forms/phỏng vấn), thời gian từ ngày … đến ngày …,
số người tham gia, trường/khoa. Mục tiêu đề xuất: ≥ 30 phiếu và 5–8 cuộc phỏng vấn ngắn.]`

Khảo sát được thiết kế để kiểm tra sáu giả thuyết, mỗi giả thuyết tương ứng một khó khăn mà sản phẩm dựa vào:

| Giả thuyết | Câu hỏi khảo sát | Kết quả |
|---|---|---|
| H1. Người học chụp slide hoặc bảng bằng điện thoại nhưng ít xem lại ảnh trước kỳ thi. | Trong một tuần, bạn chụp bao nhiêu ảnh bảng/slide? Bạn xem lại khoảng bao nhiêu phần trong số đó trước khi thi? | `[Cần số liệu]` |
| H2. Ảnh nằm lẫn trong thư viện ảnh, không gắn với môn học nên khó tìm lại. | Khi cần tìm lại ảnh bảng của một buổi học, bạn mất bao lâu? | `[Cần số liệu]` |
| H3. Người học chủ yếu đọc lại và ôn dồn, ít tự kiểm tra hay ôn giãn cách. | Bạn thường ôn bằng cách nào? Bạn bắt đầu ôn trước kỳ thi bao nhiêu ngày? | `[Cần số liệu]` |
| H4. Tự làm thẻ ghi nhớ tốn thời gian nên ít người duy trì. | Bạn đã từng dùng Anki hoặc Quizlet chưa? Nếu đã bỏ, vì sao? | `[Cần số liệu]` |
| H5. Người học đã dùng chatbot AI để học nhưng chatbot không biết họ hổng chỗ nào và không nhớ buổi trước. | Bạn dùng ChatGPT, Gemini hoặc Claude để học như thế nào? Điều gì khiến bạn chưa hài lòng? | `[Cần số liệu]` |
| H6. Người học ngại đưa tài liệu học tập lên dịch vụ AI đám mây, hoặc ngại trả phí. | Bạn có ngại tải tài liệu học tập lên dịch vụ AI không? Bạn sẵn sàng trả bao nhiêu mỗi tháng? | `[Cần số liệu]` |

`[Cần số liệu: tóm tắt kết quả theo từng giả thuyết, kèm 1–2 biểu đồ (biểu đồ cột cho H1, H3). Giả thuyết nào không
được khảo sát xác nhận thì ghi rõ và điều chỉnh phần thiết kế tương ứng.]`

Khi chưa có số liệu, H1–H6 chỉ được trình bày là giả thuyết thiết kế, không phải kết luận.

### 1.2.2 Khảo sát các ứng dụng hiện có

Phạm vi khảo sát gồm các ứng dụng có cùng mục tiêu biến tài liệu học tập thành hoạt động ôn tập có hệ thống, hoặc hỗ
trợ học với AI dựa trên tài liệu của người học. Các nền tảng khoá học trực tuyến không thuộc phạm vi so sánh.

**Anki** là ứng dụng thẻ ghi nhớ mã nguồn mở dùng lịch ôn giãn cách. Từ phiên bản 23.10, Anki tích hợp bộ lập lịch
FSRS bên cạnh thuật toán SM-2 [1], [2]. Anki chạy được khi không có mạng và lập lịch tốt, nhưng người học phải tự
tạo thẻ và giao diện khó tiếp cận với người mới.

**Quizlet** cung cấp thẻ ghi nhớ và các chế độ học như Learn và Test, cùng công cụ AI tạo thẻ và đề kiểm tra từ ghi
chú [3]. Quizlet dễ dùng và có kho học liệu lớn, nhưng dữ liệu nằm trên đám mây, nhiều tính năng AI thuộc gói trả phí,
và thẻ không gắn với slide hay ảnh của từng buổi học. `[Cần kiểm tra: tên gọi hiện tại của các tính năng AI trên
quizlet.com; trợ lý Q-Chat được nguồn thứ cấp cho là đã ngừng từ 2025 nhưng chưa thấy thông báo chính thức, nên
không nhắc tới Q-Chat nếu không xác nhận được.]`

**RemNote** kết hợp ghi chú và thẻ ghi nhớ. Ứng dụng có gia sư AI đi qua từng phần của tệp PDF, tự sinh thẻ và câu
hỏi, trả lời có trích dẫn trang, và có lịch ôn theo ngày thi [4]. Đây là sản phẩm gần nhất với hướng của đề tài; khác
biệt nằm ở chỗ RemNote là dịch vụ đám mây, không có luồng chụp bảng trên lớp rồi gắn vào đúng slide, và gia sư hoạt
động theo kiểu hỏi đáp.

**Google NotebookLM** là trợ lý AI trên tài liệu do người dùng tải lên. Từ tháng 9/2025, NotebookLM sinh được thẻ ghi
nhớ và câu hỏi trắc nghiệm từ nguồn, kèm giải thích có trích dẫn [5]. NotebookLM bám nguồn tốt nhưng chưa có lịch ôn
giãn cách. `[Cần kiểm tra: đến 30/11/2026, tính năng ôn giãn cách cho thẻ của NotebookLM mới ở mức thử nghiệm, chưa
được Google công bố; kiểm tra lại trước khi nộp.]`

**Chế độ học của chatbot đa năng.** ChatGPT Study Mode, ra mắt ngày 29/07/2025, dẫn dắt người học từng bước thay vì
đưa đáp án ngay; chế độ này được xây dựng bằng chỉ dẫn hệ thống và người học có thể tắt bất cứ lúc nào [6]. Cách
tiếp cận này linh hoạt, nhưng phương pháp dạy nằm hoàn toàn trong lời nhắc, không có lộ trình, không có bước kiểm
tra bắt buộc và không kết nối với hoạt động ôn tập. Nghiên cứu của Bastani và cộng sự [7] cho thấy rủi ro của việc
dùng AI không có rào chắn trong học tập.

**Khanmigo** của Khan Academy là gia sư AI theo phương pháp Socrates, gắn với bài tập trên nền tảng [8]. Thử nghiệm
hai năm của Oreopoulos và Low [9] cho thấy học sinh hầu như đều được dùng Khanmigo nhưng hiếm khi trao đổi thực chất
với gia sư. Khanmigo hướng tới học sinh phổ thông và không dùng tài liệu của người học, nên chỉ được đưa vào như một
tham chiếu về gia sư AI.

`[Chèn ảnh: ảnh chụp màn hình từng ứng dụng khi bạn dùng thử; ghi ngày dùng thử và phiên bản.]`

**Bảng 1.1** So sánh tính năng chính (theo thông tin công khai, `[Cần kiểm tra: ngày dùng thử]`)

| Tính năng | Anki | Quizlet | RemNote | NotebookLM | Chatbot (chế độ học) | StudySnap |
|---|---|---|---|---|---|---|
| Thẻ ôn và lịch giãn cách | Có (SM-2, FSRS) | Có chế độ Learn `[Cần kiểm tra]` | Có | Có thẻ, chưa có lịch giãn cách | Không | Có |
| AI sinh thẻ từ tài liệu | Không (cần tiện ích) | Có | Có | Có | Theo yêu cầu, không lưu thành bộ thẻ | Có, thẻ là bản nháp kèm trích đoạn nguồn |
| Đầu vào là ảnh chụp trên lớp | Không | `[Cần kiểm tra]` | `[Cần kiểm tra]` | Ảnh làm nguồn `[Cần kiểm tra]` | Có | Có, OCR trên máy, ảnh gắn vào slide do người học xác nhận |
| Tổ chức theo môn, tuần/chương, slide | Theo bộ thẻ | Theo bộ thẻ, lớp | Theo cây ghi chú | Theo notebook | Không | Có |
| Gia sư AI dẫn dắt buổi học | Không | `[Cần kiểm tra]` | Có | Có (Learning Guide) | Có | Có, theo pha và lộ trình do máy chủ kiểm soát |
| Ghi nhớ người học giữa các buổi, gắn với kết quả ôn | Không | `[Cần kiểm tra]` | `[Cần kiểm tra]` | Không | Bộ nhớ chung, không gắn kết quả ôn | Có, theo từng môn |
| Ôn khi không có mạng | Có | `[Cần kiểm tra]` | Có | Không | Không | Có |
| Nơi lưu dữ liệu | Thiết bị và AnkiWeb | Đám mây | Đám mây | Đám mây | Đám mây | Máy chủ tự host; ảnh gốc trên iPhone |
| Nền tảng | Máy tính, Android, iOS, web | Web, Android, iOS | Máy tính, web, Android, iOS | Web, Android, iOS | Web, di động | iPhone và máy chủ Docker |

### 1.2.3 Nhận xét

Các ứng dụng hiện có giải quyết tốt từng phần riêng lẻ: Anki mạnh về lập lịch ôn, Quizlet và NotebookLM mạnh về sinh
nội dung từ tài liệu, chatbot và Khanmigo mạnh về đối thoại. Tuy nhiên, chưa ứng dụng nào nối liền ba bước: ghi lại
nội dung ngay trên lớp, biến nội dung đó thành câu hỏi gắn với đúng bài học, và đưa câu hỏi vào lịch ôn cùng với
một gia sư biết người học đang yếu ở đâu. Ngoài ra, phần lớn các giải pháp có AI đều yêu cầu đưa tài liệu lên đám
mây của nhà cung cấp. Đây là khoảng trống mà đề tài hướng tới.

## 1.3 Cơ sở lý thuyết

### 1.3.1 Hiệu ứng chụp ảnh và ghi nhớ trong học tập

Nghiên cứu về mối quan hệ giữa hành vi chụp ảnh và trí nhớ được chú ý rộng rãi từ công trình thực nghiệm của Linda
A. Henkel [10]. Henkel phát hiện hiệu ứng suy giảm ghi nhớ do chụp ảnh (photo-taking-impairment effect): người tham
quan bảo tàng chụp toàn bộ một hiện vật nhớ được ít hiện vật hơn, đồng thời nhớ ít chi tiết và vị trí của hiện vật
hơn so với người chỉ quan sát. Để giải thích, Henkel đề xuất giả thuyết giảm tải nhận thức (cognitive offloading):
người chụp vô thức giao việc ghi nhớ cho thiết bị. Nghiên cứu cũng chỉ ra một giới hạn quan trọng: khi người tham gia
phóng to vào một chi tiết cụ thể của hiện vật lúc chụp, hiệu ứng suy giảm không còn xuất hiện, do thao tác này đòi
hỏi sự chú ý tập trung.

Soares và Storm [11] tiếp tục phân tích cơ chế và đề xuất giả thuyết mất gắn kết chú ý (attentional disengagement).
Hai tác giả cho thấy hiệu ứng suy giảm vẫn xảy ra khi người tham gia biết trước ảnh sẽ bị xoá ngay và không thể xem
lại. Như vậy, nguyên nhân không chỉ nằm ở việc dựa dẫm vào bộ nhớ ngoài, mà còn ở việc chú ý bị rút khỏi đối tượng
ngay tại thời điểm bấm máy. Barasch và cộng sự [12] làm rõ thêm sự dịch chuyển chú ý giữa các giác quan: chủ động chụp
ảnh giúp nhận diện tốt hơn các chi tiết thị giác trong khung hình, nhưng làm giảm trí nhớ thính giác về cùng trải nghiệm.

Trong bối cảnh nghe giảng, Wong và Lim [13] so sánh ghi chép tay với chụp ảnh slide khi học qua video bài giảng. Kết
quả cho thấy ghi chép tay giúp nhớ nội dung tốt hơn chụp ảnh slide hoặc không ghi chép, kể cả khi nhóm chụp ảnh được
xem lại toàn bộ slide; ghi chép tay cũng làm giảm tâm trí lang thang (mind-wandering), và đây là yếu tố trung gian
giải thích khác biệt. Đáng chú ý, người học đánh giá ba cách làm này hiệu quả như nhau. Trego và cộng sự [14] khảo sát
việc chụp ảnh slide và ghi chép trong cả lớp học trực tiếp và trực tuyến. Ở lớp trực tiếp, chụp ảnh slide làm giảm
khả năng nhớ nội dung trên slide; ở môi trường trực tuyến, chụp ảnh không làm thay đổi trí nhớ tổng thể, nhưng nội
dung được chụp lại được nhớ tốt hơn nội dung không chụp. Ghi chép giúp nhớ tốt hơn ở cả hai môi trường. Nhóm tác giả
nhận định ảnh hưởng của việc chụp ảnh phụ thuộc bối cảnh học tập và coi kết quả là bước đầu.

Các nghiên cứu trên cho thấy bản thân hành vi chụp ảnh không tạo ra ghi nhớ; giá trị của ảnh nằm ở việc người học có
quay lại xử lý nội dung đó một cách chủ động hay không. Đây là tiền đề cho các kỹ thuật ở mục 1.3.2.

### 1.3.2 Đường cong quên, gợi nhớ chủ động và ôn giãn cách

Nền tảng của các nghiên cứu về ghi nhớ là công trình của Hermann Ebbinghaus [15]. Tự làm đối tượng thí nghiệm, Ebbinghaus học thuộc các danh sách âm tiết vô nghĩa rồi đo lượng công sức tiết kiệm được khi học lại sau những khoảng thời gian khác nhau (phương pháp tiết kiệm, savings method). Kết quả là đường cong quên (forgetting curve): lượng ghi nhớ giảm nhanh nhất trong vài giờ và ngày đầu sau khi học, sau đó giảm chậm dần. Murre và Dros [16] lặp lại thí nghiệm này năm 2015 với các khoảng 20 phút, 1 giờ, 9 giờ, 1 ngày, 2 ngày và 31 ngày, thu được đường cong tương tự số liệu gốc. Đường cong quên cho thấy nếu nội dung chụp trên lớp không được quay lại trong vài ngày đầu, phần lớn sẽ bị quên trước khi người học kịp ôn, và mỗi lần ôn lại giúp quá trình quên diễn ra chậm hơn. Câu hỏi đặt ra là nên ôn bằng cách nào và vào lúc nào.

Để chuyển thông tin ban đầu thành tri thức bền vững, khoa học nhận thức nhấn mạnh việc kết hợp phương pháp tương tác
với tri thức và cách phân bổ thời gian ôn. Trong tổng quan của Dunlosky và cộng sự [17], thực hành kiểm tra (practice
testing) và thực hành phân bổ (distributed practice) là hai kỹ thuật duy nhất trong mười kỹ thuật được đánh giá đạt
mức hữu dụng cao (high utility), với hiệu quả nhất quán trên nhiều lứa tuổi, dạng tài liệu và cách đo lường. Ngược
lại, đọc lại và tô đậm được xếp vào nhóm hữu dụng thấp.

Về cơ chế, thực nghiệm của Roediger và Karpicke [18] về hiệu ứng kiểm tra (testing effect) cho thấy tự nhớ lại thông
tin củng cố trí nhớ dài hạn tốt hơn đọc lại. Ở bài kiểm tra sau 5 phút, nhóm đọc lại đạt kết quả cao hơn và tự tin hơn;
nhưng ở bài kiểm tra sau 2 ngày và 1 tuần, nhóm tự kiểm tra nhớ được nhiều hơn rõ rệt. Như vậy, tự kiểm tra không chỉ
là công cụ đánh giá mà còn là một quá trình củng cố trí nhớ.

Bổ sung cho cơ chế nhớ lại, tổng hợp định lượng của Cepeda và cộng sự [19] trên các nghiên cứu về ghi nhớ ngôn ngữ xác
nhận các lượt ôn được phân bổ cách nhau giúp nhớ lâu hơn học dồn (massed practice). Nghiên cứu tiếp theo của Cepeda
và cộng sự [20] cho thấy khoảng cách ôn tối ưu tăng theo thời gian cần duy trì trí nhớ, nhưng tỉ lệ của nó so với thời
gian đó giảm dần: khoảng 20–40% nếu cần nhớ trong 1 tuần, và khoảng 5–10% nếu cần nhớ trong 1 năm. Kết hợp tự kiểm tra
với lịch ôn giãn cách tạo thành quy trình học lại liên tiếp (successive relearning), giúp hạn chế quên và duy trì tri
thức dài hạn.

### 1.3.3 Hiệu chỉnh siêu nhận thức và bẫy tự tin quá mức

Một rào cản lớn với việc tự học là sự thiếu chính xác khi tự giám sát nhận thức (metacognitive monitoring). Dunlosky và
Rawson [21] chứng minh mối liên hệ trực tiếp giữa độ chính xác của tự đánh giá (calibration accuracy) và kết quả ghi
nhớ dài hạn. Khi tự đánh giá mức độ đã học (judgments of learning), người học thường tự tin quá mức (overconfidence),
cho rằng mình đã thuộc bài hơn so với thực tế. Hệ quả là người học dừng ôn quá sớm, khi tri thức chưa được mã hoá đủ
sâu. Trên bài kiểm tra sau 2 ngày, người có tự đánh giá chính xác hơn nhớ được nhiều hơn rõ rệt. Nghiên cứu đề xuất dùng
tiêu chuẩn chấm rõ ràng (như đơn vị ý tưởng, idea-unit standards), hoặc yêu cầu người học tự chấm và nêu mức tự tin
trước khi nhận phản hồi, để nâng cao độ chính xác của tự giám sát.

Mức tự tin còn ảnh hưởng tới việc sửa lỗi. Butterfield và Metcalfe [22] phát hiện hiệu ứng siêu sửa lỗi
(hypercorrection effect): những lỗi sai được trả lời với độ tự tin cao, khi nhận phản hồi đúng, lại được sửa tốt hơn
những lỗi sai khi không chắc chắn. Vì vậy, việc yêu cầu người học nêu mức tự tin trước khi xem đáp án vừa giúp hiệu
chỉnh tự đánh giá, vừa giúp nhận diện những lỗi sai đáng ôn lại sớm.

### 1.3.4 Học với gia sư và trí tuệ nhân tạo

Học một kèm một với gia sư từ lâu được coi là hình thức dạy học hiệu quả. Bloom [23] báo cáo học sinh học với gia sư
riêng đạt kết quả cao hơn khoảng hai độ lệch chuẩn so với lớp học thông thường, gọi là "bài toán 2 sigma". Tuy nhiên,
tổng hợp sau đó của VanLehn [24] cho thấy mức chênh lệch thực tế nhỏ hơn nhiều, và các hệ thống gia sư thông minh
(intelligent tutoring systems, ITS) hướng dẫn theo từng bước đạt hiệu quả gần với gia sư là người. Một ITS điển hình
gồm ba thành phần: mô hình người học, mô hình miền tri thức và mô hình sư phạm.

Hai kỹ thuật thường được gia sư sử dụng cũng có cơ sở thực nghiệm. Chi và cộng sự [25] cho thấy yêu cầu người học tự
giải thích (self-explanation) trong khi học giúp hiểu sâu hơn. Richland và cộng sự [26] cho thấy trả lời thử trước khi
được dạy (pretesting), kể cả khi trả lời sai, giúp học phần nội dung sau tốt hơn.

Các mô hình ngôn ngữ lớn mở ra khả năng xây dựng gia sư với chi phí thấp, nhưng nghiên cứu gần đây cho thấy hai rủi ro.
Thứ nhất, trong một thử nghiệm ngẫu nhiên với học sinh trung học, Bastani và cộng sự [7] ghi nhận học sinh dùng
chatbot AI không có rào chắn đạt kết quả tốt hơn trong lúc luyện tập nhưng kém hơn khi làm bài kiểm tra không có AI;
phiên bản được thiết kế để gợi ý từng bước thay vì đưa đáp án hạn chế được tác hại này. Thứ hai, trong thử nghiệm hai
năm tại 18 trường trung học cơ sở, Oreopoulos và Low [9] ghi nhận học sinh hầu như đều có quyền dùng gia sư AI
Khanmigo nhưng hiếm khi thực sự trao đổi về nội dung môn học với gia sư. Từ đó có thể thấy một gia sư AI hữu ích cần có
khung sư phạm buộc người học tự nhớ lại và tự giải thích, đồng thời cần được gắn vào một hoạt động học mà người học
đã quen thực hiện, thay vì chỉ là một công cụ có sẵn.

### 1.3.5 Tổng hợp

| Cơ sở lý thuyết | Hệ quả đối với thiết kế |
|---|---|
| Chụp ảnh không tự tạo ra ghi nhớ [10]–[14] | Ảnh chụp phải được gắn với môn học và trở thành câu hỏi để ôn, không chỉ được lưu trữ |
| Đường cong quên, tự kiểm tra và ôn giãn cách [15]–[20] | Ôn bằng thẻ hỏi–đáp, người học tự nhớ trước khi xem; lịch ôn giãn cách |
| Tự tin quá mức và siêu sửa lỗi [21], [22] | Người học chọn mức tự tin trước khi lật thẻ; lỗi sai khi tự tin được ôn lại sớm hơn |
| Gia sư, tự giải thích, kiểm tra trước [23]–[26] | Gia sư AI có mô hình người học theo môn, hỏi trước khi giảng, yêu cầu tự giải thích |
| Rủi ro của AI tạo sinh [7], [9] | Gia sư không đưa đáp án trực tiếp; gắn với tài liệu và vòng ôn hằng ngày của chính người học |

Chi tiết cách các nguyên tắc này được hiện thực hoá được trình bày ở Chương 4.

## 1.4 Mục tiêu và phạm vi đề tài

Từ các vấn đề ở mục 1.1, kết quả khảo sát ở mục 1.2 và cơ sở lý thuyết ở mục 1.3, đồ án đặt mục tiêu thiết kế, xây
dựng và đánh giá sơ bộ một ứng dụng di động giúp người học biến nội dung đã ghi lại trên giảng đường thành hoạt động
ôn tập có chủ đích. Cụ thể, ứng dụng cần:

- cho phép ghi lại nhanh nội dung trên lớp và gắn ngay với môn học, tuần hoặc chương, và slide tương ứng;
- tạo thẻ ôn từ ảnh chụp và tài liệu môn học với sự hỗ trợ của AI, trong đó người học là người duyệt cuối cùng;
- nhắc người học ôn theo lịch giãn cách, có bước tự nhớ lại và nêu mức tự tin trước khi xem đáp án, kể cả khi không
  có mạng;
- cung cấp một gia sư AI dạy theo tài liệu của môn học, ghi nhớ điểm yếu của người học và đưa các điểm yếu đó trở lại
  vòng ôn tập;
- cho phép một nhóm bạn học dùng chung một máy chủ do chính nhóm vận hành và chia sẻ môn học với nhau.

Về mục tiêu giáo dục, đồ án đề xuất các chỉ số mà ứng dụng ghi lại được: thời gian từ lúc chụp đến lúc có thẻ ôn đã
duyệt, số ngày ôn trong tuần, tỉ lệ nhớ trên thẻ đến hạn, tỉ lệ thẻ ở mức vững trước kỳ thi, và độ khớp giữa mức tự
tin với kết quả. `[Chủ dự án xác nhận: các ngưỡng cụ thể (ví dụ ôn ≥ 5 ngày/tuần, tỉ lệ nhớ ≥ 80%) là mục tiêu đề
xuất, chưa có số đo.]`

**Phạm vi.** Đối tượng là sinh viên đại học học các môn có slide bài giảng, và người tự học theo chủ đề. Ứng dụng
chạy trên iPhone (iOS 16.4 trở lên) cùng một máy chủ tự host chạy bằng Docker. Đồ án không xây dựng phiên bản Android
hoặc web cho người học, không có phân hệ dành cho giảng viên, và không định hướng thương mại hoá. Thông qua một thử
nghiệm quy mô nhỏ, đồ án kiểm chứng sơ bộ việc người học có quay lại ôn nội dung đã ghi lại hay không; đồ án không
khẳng định hiệu quả học tập vượt trội.


## 1.5 Định hướng giải pháp

Đồ án tiếp cận theo hướng local-first kết hợp máy chủ tự host. Dữ liệu ôn tập và ảnh gốc nằm trên thiết bị của người
học, việc ôn diễn ra được khi không có mạng, còn các tác vụ nặng như xử lý tài liệu, sinh thẻ và gia sư AI chạy trên
một máy chủ do người học hoặc nhóm bạn học tự vận hành. Hướng này được chọn để bảo vệ tài liệu học tập của người học
và để cả nhóm có thể dùng chung một hạ tầng với chi phí thấp.

Giải pháp là ứng dụng StudySnap, tổ chức quanh một vòng học khép kín: chụp trên lớp, gắn với slide, sinh thẻ nháp,
người học duyệt, ôn theo lịch giãn cách. Chữ trong ảnh được nhận dạng ngay trên iPhone, sau đó được so khớp với slide
của môn để người học xác nhận. Thẻ do AI tạo luôn ở trạng thái nháp và kèm trích đoạn nguồn. Gia sư AI dạy theo các
pha thăm dò, lập lộ trình, giảng và kiểm tra, do máy chủ kiểm soát thứ tự, và viết thẻ ôn cho những chỗ người học còn
hổng. Thành viên trong nhóm bạn học dùng chung máy chủ và có thể chia sẻ môn học với nhau ở chế độ chỉ đọc.

Đóng góp chính của đồ án gồm: (i) luồng gắn ảnh chụp trên lớp với slide bài giảng; (ii) gia sư AI vận hành trong một
khung sư phạm do máy chủ kiểm soát và khép vòng với hoạt động ôn tập; (iii) lịch ôn có tính đến mức tự tin, chạy được
khi không có mạng. Các đóng góp này được trình bày chi tiết ở Chương 5.


## 1.6 Bố cục đồ án

Phần còn lại của báo cáo được tổ chức như sau.

Chương 2 phân tích yêu cầu của hệ thống. Chương này trình bày biểu đồ use case tổng quát cùng các tác nhân, và
các biểu đồ phân rã cho bốn nhóm chức năng chính gồm quản lý môn học và tài liệu, chụp bài và thẻ ôn, ôn tập, và học
với gia sư AI. Tiếp theo, chương mô tả các quy trình nghiệp vụ, đặc tả chi tiết những use case quan trọng nhất và
nêu các yêu cầu phi chức năng về hoạt động ngoại tuyến, quyền riêng tư và bảo mật.

Chương 3 giới thiệu các công nghệ được sử dụng, gồm nền tảng phát triển ứng dụng di động và máy chủ, các kỹ thuật
nhận dạng chữ trong ảnh, cách tích hợp mô hình ngôn ngữ lớn, thuật toán lập lịch ôn tập và cơ chế đồng bộ ngoại tuyến.
Với mỗi công nghệ, chương phân tích yêu cầu mà công nghệ đó giải quyết, các phương án thay thế và lý do lựa chọn.

Chương 4 trình bày thiết kế và triển khai hệ thống. Chương này bắt đầu với kiến trúc tổng thể, sau đó trình bày thiết
kế trải nghiệm học tập, thiết kế giao diện, thiết kế lớp và cơ sở dữ liệu. Phần cuối chương mô tả quá trình xây dựng
ứng dụng, kết quả kiểm thử, cách triển khai và kết quả đánh giá với người dùng.

Chương 5 trình bày các giải pháp đóng góp nổi bật của đồ án, gồm luồng gắn ảnh chụp với slide, gia sư AI trong khung
sư phạm và lịch ôn có tính đến mức tự tin. Chương kết thúc bằng phần kết luận, đánh giá những gì đồ án đã và chưa đạt
được, và đề xuất hướng phát triển.

# CHƯƠNG 2. PHÂN TÍCH YÊU CẦU

Chương 1 đã xác định khoảng trống giữa việc ghi lại nội dung trên lớp và việc ôn tập, đồng thời rút ra các nguyên tắc
thiết kế từ cơ sở lý thuyết. Chương 2 chuyển các nguyên tắc đó thành yêu cầu cụ thể của hệ thống. Chương trình bày
tổng quan chức năng và các tác nhân qua biểu đồ use case ở mục 2.1, các quy trình nghiệp vụ chính ở mục 2.2, đặc tả chi
tiết sáu use case quan trọng ở mục 2.3 và các yêu cầu phi chức năng ở mục 2.4.

## 2.1 Tổng quan chức năng

### 2.1.1 Biểu đồ use case tổng quát

`[Chèn sơ đồ: Hình 2.1 Biểu đồ use case tổng quát]`

```plantuml
@startuml
left to right direction
skinparam packageStyle rectangle
actor "Người học" as NH
actor "Thành viên nhóm" as TV
actor "Chủ máy chủ" as CMC
actor "Dịch vụ AI" as AI
TV -|> NH
rectangle StudySnap {
  usecase "Thiết lập lần đầu" as UC1
  usecase "Quản lý môn học và tài liệu" as UC2
  usecase "Chụp bài và thẻ ôn" as UC3
  usecase "Ôn tập" as UC4
  usecase "Học với gia sư AI" as UC5
  usecase "Xem tiến độ học tập" as UC6
  usecase "Cấu hình AI" as UC7
  usecase "Quản lý tài khoản" as UC8
  usecase "Xem môn học được chia sẻ" as UC9
  usecase "Quản trị máy chủ" as UC10
}
NH --> UC1
NH --> UC2
NH --> UC3
NH --> UC4
NH --> UC5
NH --> UC6
NH --> UC7
NH --> UC8
TV --> UC9
CMC --> UC10
UC3 --> AI
UC5 --> AI
@enduml
```

Hệ thống có bốn tác nhân. **Người học** là sinh viên dùng ứng dụng iPhone hằng ngày. **Thành viên nhóm** là người học dùng chung máy chủ của một bạn trong nhóm, được biểu diễn bằng quan hệ kế thừa từ Người học. **Chủ máy chủ** là người cài đặt và vận hành máy chủ, quản trị qua trang web và đồng thời cũng có thể là một người học. **Dịch vụ AI** là tác nhân phụ, gồm các nhà cung cấp mô hình ngôn ngữ, công cụ dòng lệnh Claude hoặc Codex trên máy chủ và Apple Intelligence trên iPhone.

Người học là tác nhân chính với tám nhóm chức năng. **Thiết lập lần đầu** đưa người học qua năm bước: kết nối máy
chủ, đăng nhập, chọn cách AI soạn thẻ và tạo môn học đầu tiên. **Quản lý môn học và tài liệu** cho phép tạo môn theo ba
loại (đầy đủ, chỉ ghi chép ảnh, gia sư tự do), chia theo tuần hoặc chương, đặt ngày thi và tải slide bài giảng.
**Chụp bài và thẻ ôn** là luồng chính trên lớp. **Ôn tập** diễn ra hằng ngày theo lịch giãn cách. **Học với gia sư AI**
dành cho những chương khó. **Xem tiến độ học tập** gồm màn Hôm nay và màn Hiệu suất học. **Cấu hình AI** cho phép chọn
nơi AI chạy (trên iPhone, trên máy chủ hoặc bằng khoá API riêng). Thành viên nhóm có thêm chức năng xem môn học được
chia sẻ. Chủ máy chủ quản trị hệ thống qua trang web.

### 2.1.2 Biểu đồ use case phân rã "Quản lý môn học và tài liệu"

`[Chèn sơ đồ: Hình 2.2]`

```plantuml
@startuml
left to right direction
actor "Người học" as NH
actor "Thành viên nhóm" as TV
rectangle "Quản lý môn học và tài liệu" {
  usecase "Tạo môn học" as A1
  usecase "Chọn loại môn và cách chia (tuần/chương)" as A2
  usecase "Đặt ngày thi" as A3
  usecase "Tải tài liệu PDF/PPTX" as A4
  usecase "Xem slide" as A5
  usecase "Chia sẻ môn học" as A6
  usecase "Xoá môn học" as A7
}
NH --> A1
NH --> A3
NH --> A4
NH --> A5
NH --> A6
NH --> A7
A1 ..> A2 : <<include>>
TV --> A5
@enduml
```

Người học tạo môn học và chọn một trong ba loại: **Đầy đủ** (có slide, có khớp ảnh với slide), **Ghi chép ảnh**
(không có slide) và **Gia sư tự do** (học theo chủ đề, không cần tài liệu). Tài liệu PDF hoặc PPTX được tải lên máy chủ
và xử lý nền thành ảnh và chữ của từng trang. Người học có thể chia sẻ môn học ở chế độ chỉ đọc cho các thành viên khác
trên cùng máy chủ.

### 2.1.3 Biểu đồ use case phân rã "Chụp bài và thẻ ôn"

`[Chèn sơ đồ: Hình 2.3]`

```plantuml
@startuml
left to right direction
actor "Người học" as NH
actor "Dịch vụ AI" as AI
rectangle "Chụp bài và thẻ ôn" {
  usecase "Chụp ảnh gắn môn học" as B1
  usecase "Nhận dạng chữ trong ảnh" as B2
  usecase "Xác nhận slide tương ứng" as B3
  usecase "Sinh thẻ nháp" as B4
  usecase "Duyệt thẻ nháp" as B5
  usecase "Tự viết thẻ" as B6
  usecase "Sinh thẻ từ slide" as B7
}
NH --> B1
NH --> B3
NH --> B5
NH --> B6
NH --> B7
B1 ..> B2 : <<include>>
B3 <.. B4 : <<extend>>
B7 ..> B4 : <<include>>
B4 --> AI
@enduml
```

### 2.1.4 Biểu đồ use case phân rã "Ôn tập"

`[Chèn sơ đồ: Hình 2.4]`

```plantuml
@startuml
left to right direction
actor "Người học" as NH
rectangle "Ôn tập" {
  usecase "Ôn thẻ đến hạn" as C1
  usecase "Lọc theo môn học" as C2
  usecase "Chọn mức tự tin" as C3
  usecase "Tự chấm kết quả" as C4
  usecase "Xem slide nguồn" as C5
  usecase "Ôn trước hạn để luyện thi" as C6
  usecase "Nhận nhắc ôn" as C7
}
NH --> C1
NH --> C6
NH --> C7
C1 ..> C3 : <<include>>
C1 ..> C4 : <<include>>
C2 .> C1 : <<extend>>
C5 .> C1 : <<extend>>
@enduml
```

### 2.1.5 Biểu đồ use case phân rã "Học với gia sư AI"

`[Chèn sơ đồ: Hình 2.5]`

```plantuml
@startuml
left to right direction
actor "Người học" as NH
actor "Dịch vụ AI" as AI
rectangle "Học với gia sư AI" {
  usecase "Bắt đầu buổi học" as D1
  usecase "Trả lời câu thăm dò" as D2
  usecase "Chọn sở thích học" as D3
  usecase "Theo lộ trình học" as D4
  usecase "Trả lời câu kiểm tra" as D5
  usecase "Dừng hoặc tiếp tục buổi" as D6
  usecase "Xem tổng kết và thẻ nháp" as D7
}
NH --> D1
NH --> D6
NH --> D7
D1 ..> D2 : <<include>>
D1 ..> D3 : <<include>>
D1 ..> D4 : <<include>>
D4 ..> D5 : <<include>>
D1 --> AI
@enduml
```

Mỗi buổi học trải qua các pha theo thứ tự cố định: thăm dò, sở thích, lập lộ trình, giảng và kiểm tra, tổng kết. Thứ tự
này do máy chủ kiểm soát (xem mục 2.3.4).

### 2.1.6 Biểu đồ use case phân rã "Quản trị máy chủ"

`[Chèn sơ đồ: Hình 2.6]`

```plantuml
@startuml
left to right direction
actor "Chủ máy chủ" as CMC
rectangle "Quản trị máy chủ" {
  usecase "Đăng nhập công cụ gia sư" as E1
  usecase "Cấp quyền dùng gia sư" as E2
  usecase "Quản lý người dùng" as E3
  usecase "Theo dõi chi phí gia sư" as E4
  usecase "Xem phiên gia sư" as E5
  usecase "Xem nhật ký hệ thống" as E6
  usecase "Quản lý dữ liệu" as E7
}
CMC --> E1
CMC --> E2
CMC --> E3
CMC --> E4
CMC --> E5
CMC --> E6
CMC --> E7
@enduml
```

## 2.2 Quy trình nghiệp vụ

### 2.2.1 Vòng học từ giảng đường đến ôn tập

`[Chèn sơ đồ: Hình 2.7 Biểu đồ hoạt động vòng học]`

```plantuml
@startuml
|Người học|
start
:Chụp ảnh bảng hoặc slide trên lớp;
|iPhone|
:Nhận dạng chữ trong ảnh (Apple Vision);
|Máy chủ|
:So khớp chữ với slide của tuần/chương;
:Trả về slide gợi ý và các lựa chọn;
|Người học|
:Xác nhận slide hoặc chọn "Không gắn";
|Máy chủ|
:Sinh 1–3 thẻ nháp kèm trích đoạn nguồn;
|Người học|
:Duyệt thẻ: chấp nhận, sửa hoặc bỏ;
repeat
  :Nhận nhắc ôn khi thẻ đến hạn;
  :Ôn thẻ: chọn mức tự tin, lật, tự chấm;
  |iPhone|
  :Cập nhật lịch ôn trên máy, đồng bộ khi có mạng;
  |Người học|
repeat while (Còn thẻ đến hạn ở các ngày sau?) is (có)
stop
@enduml
```

Quy trình này nối các use case Chụp bài, Duyệt thẻ và Ôn tập thành một vòng khép kín. Hai điểm quyết định nằm ở người
học: xác nhận slide và duyệt thẻ. Hệ thống không bao giờ tự gắn ảnh vào slide hay tự đưa thẻ AI vào lịch ôn.

### 2.2.2 Buổi học với gia sư AI và vòng phản hồi về ôn tập

`[Chèn sơ đồ: Hình 2.8 Biểu đồ hoạt động buổi học với gia sư]`

```plantuml
@startuml
|Người học|
start
:Chọn tuần/chương và nhập mục tiêu;
|Máy chủ|
:Gói tài liệu và hồ sơ người học theo môn;
|Gia sư AI|
:Thăm dò: ôn điểm yếu cũ, hỏi tối đa 5 câu;
:Hỏi sở thích học (thời lượng, độ sâu);
:Lập lộ trình dạng đồ thị có hướng (1–16 bước);
repeat
  :Yêu cầu người học đoán trước;
  :Giảng có trích nguồn;
  :Đặt câu kiểm tra;
  |Người học|
  :Trả lời, nêu mức tự tin, tự giải thích;
  |Gia sư AI|
repeat while (Còn bước chưa kiểm tra?) is (có)
:Tổng kết, đánh giá mức hiểu 1–5;
:Viết tối đa 5 thẻ nháp cho điểm yếu;
|Máy chủ|
:Lưu đánh giá vào hồ sơ môn học;
|Người học|
:Duyệt thẻ nháp, thẻ vào lịch ôn;
stop
@enduml
```

Kết quả ôn tập 30 ngày gần nhất và đánh giá của 5 buổi gần nhất được đưa vào buổi gia sư tiếp theo, nên gia sư bắt
đầu từ những điểm người học còn yếu.

## 2.3 Đặc tả use case

Sáu use case được chọn là những chức năng tạo nên vòng học của sản phẩm.

### 2.3.1 Đặc tả use case "Chụp bài và xác nhận slide"

**Bảng 2.1** Đặc tả use case Chụp bài và xác nhận slide

| Mục | Nội dung |
|---|---|
| Mã, tên | UC-01 Chụp bài và xác nhận slide |
| Tác nhân | Người học; Dịch vụ AI (phụ) |
| Tiền điều kiện | Đã đăng nhập; có ít nhất một môn học. Với môn loại Đầy đủ, tuần/chương hiện tại có tài liệu đã xử lý xong |
| Luồng chính | 1. Người học mở màn Chụp; môn học và tuần/chương hiện tại được chọn sẵn. 2. Người học chụp ảnh, có thể ghi chú một dòng. 3. Ứng dụng nhận dạng chữ trong ảnh ngay trên iPhone. 4. Ứng dụng gửi phần chữ (không gửi ảnh) lên máy chủ. 5. Máy chủ so khớp chữ với chữ của các slide, không phân biệt dấu, trả về một slide gợi ý và ba lựa chọn khác kèm mức tin cậy cao, trung bình hoặc thấp. 6. Người học chọn một slide hoặc chọn "Không gắn". 7. Máy chủ sinh 1–3 thẻ nháp kèm trích đoạn nguồn. |
| Luồng thay thế | 3a. Người học đã chọn nhận dạng chữ trên máy chủ: ảnh được gửi lên, đọc trong một lượt và không được lưu. 5a. Độ khớp trong tuần thấp: máy chủ tìm trong toàn bộ môn học và ghi rõ slide gợi ý thuộc chương nào. 6a. Mất mạng: lựa chọn được lưu vào hàng đợi trên máy và gửi khi có mạng. 7a. Người học chọn soạn thẻ trên iPhone: Apple Intelligence sinh thẻ trên máy rồi gửi bản nháp lên máy chủ. |
| Ngoại lệ | Không đọc được chữ: ảnh vẫn được lưu, không có gợi ý slide. Tài liệu chưa xử lý xong: ảnh chờ khớp. |
| Hậu điều kiện | Ảnh được gắn với một slide hoặc ở trạng thái không gắn; thẻ nháp xuất hiện ở màn Thẻ ôn |
| Quy tắc | Hệ thống không tự gắn slide khi chưa có xác nhận của người học. Ảnh gốc chỉ lưu trên iPhone theo mặc định |

### 2.3.2 Đặc tả use case "Duyệt thẻ nháp"

**Bảng 2.2** Đặc tả use case Duyệt thẻ nháp

| Mục | Nội dung |
|---|---|
| Mã, tên | UC-02 Duyệt thẻ nháp |
| Tác nhân | Người học |
| Tiền điều kiện | Có ít nhất một thẻ ở trạng thái nháp (sinh từ ảnh chụp, từ slide hoặc từ gia sư) |
| Luồng chính | 1. Người học mở màn Thẻ ôn, mục Nháp. 2. Hệ thống hiển thị từng thẻ gồm mặt trước, mặt sau và nguồn gốc (từ slide, từ ảnh chụp hoặc từ gia sư). 3. Người học chọn Duyệt, Sửa hoặc Bỏ. 4. Thẻ được duyệt chuyển sang mục Đã duyệt và vào lịch ôn. |
| Luồng thay thế | 3a. Người học chọn Sửa, chỉnh nội dung hai mặt rồi chọn Lưu và duyệt. 2a. Thẻ có trích dẫn không khớp nguồn: hệ thống hiển thị cảnh báo "Cần kiểm tra" để người học xem kỹ trước khi duyệt. 2b. Thẻ đang được AI tạo: hệ thống hiển thị trạng thái đang tạo; nếu tạo thất bại, người học chọn Thử lại hoặc mở Cài đặt AI. |
| Ngoại lệ | Mặt trước hoặc mặt sau để trống khi sửa: hệ thống báo thiếu nội dung và không lưu |
| Hậu điều kiện | Thẻ đã duyệt vào lịch ôn; thẻ bị bỏ không xuất hiện khi ôn |
| Quy tắc | Chỉ thẻ đã duyệt mới được đưa vào lịch ôn. Máy chủ đối chiếu trích đoạn của thẻ với nguồn và gắn cờ khi không khớp |

### 2.3.3 Đặc tả use case "Ôn tập"

**Bảng 2.3** Đặc tả use case Ôn tập

| Mục | Nội dung |
|---|---|
| Mã, tên | UC-03 Ôn tập |
| Tác nhân | Người học |
| Tiền điều kiện | Có thẻ đã duyệt đến hạn, hoặc người học chọn Ôn trước hạn |
| Luồng chính | 1. Người học mở màn Ôn tập, từ thông báo nhắc ôn hoặc từ mục Việc tiếp theo. 2. Người học có thể lọc theo môn học. 3. Với mỗi thẻ (tối đa 10 thẻ mỗi phiên): đọc câu hỏi, chọn mức tự tin từ 1 đến 5, chờ ít nhất 3 giây, lật thẻ, tự chấm Nhớ, Mơ hồ hoặc Quên. 4. Lịch ôn của thẻ được cập nhật ngay trên máy. 5. Hết phiên, hệ thống mời ôn tiếp hoặc luyện lại các thẻ đã quên. |
| Luồng thay thế | 3a. Người học xem slide nguồn sau khi lật thẻ. 4a. Không có mạng: kết quả ôn được ghi vào cơ sở dữ liệu trên máy và đồng bộ khi có mạng. 1a. Ôn trước hạn để luyện thi: kết quả không làm thay đổi lịch ôn. |
| Hậu điều kiện | Mỗi thẻ có bậc và ngày ôn kế tiếp mới; số liệu ở màn Hôm nay và Hiệu suất học được cập nhật |
| Quy tắc | Thẻ bị chấm Quên khi người học đã chọn mức tự tin từ 4 trở lên được ôn lại sau 12 giờ thay vì 1 ngày |

### 2.3.4 Đặc tả use case "Học với gia sư AI"

**Bảng 2.4** Đặc tả use case Học với gia sư AI

| Mục | Nội dung |
|---|---|
| Mã, tên | UC-04 Học với gia sư AI |
| Tác nhân | Người học; Dịch vụ AI (công cụ dòng lệnh Claude hoặc Codex trên máy chủ) |
| Tiền điều kiện | Chủ máy chủ đã đăng nhập công cụ gia sư và cấp quyền cho người học; máy chủ có kết nối Internet |
| Luồng chính | 1. Người học chọn tuần/chương (hoặc chủ đề tự do) và nhập mục tiêu. 2. Máy chủ gói tài liệu (tối đa 60.000 ký tự) và hồ sơ người học của môn. 3. Pha thăm dò: gia sư hỏi 2–3 câu về điểm yếu cũ, sau đó tối đa 5 câu thăm dò; người học trả lời kèm mức tự tin và phần tự giải thích. 4. Pha sở thích: tối đa 4 câu về thời lượng, độ sâu, kiểu câu hỏi. 5. Pha lập lộ trình: lộ trình dạng đồ thị có hướng không chu trình, 1–16 bước. 6. Pha giảng: mỗi bước gồm câu đoán trước, phần giảng có trích nguồn, câu kiểm tra và đánh dấu trạng thái bước. 7. Pha tổng kết: đánh giá mức hiểu từ 1 đến 5 và viết tối đa 5 thẻ nháp cho điểm yếu. |
| Luồng thay thế | 1a. Người học dừng buổi: gia sư có 90 giây để đánh giá phần đã học. 6a. Tiến trình gia sư bị ngắt hoặc mất mạng: người học bấm Tiếp tục, máy chủ phát lại nhật ký sự kiện để khôi phục buổi học. |
| Ngoại lệ | Gia sư gọi sai thứ tự pha 3 lần liên tiếp: buổi học bị đánh dấu lỗi. Công cụ gia sư mất đăng nhập: hệ thống báo lỗi, chủ máy chủ đăng nhập lại ở trang quản trị. |
| Hậu điều kiện | Đánh giá được lưu vào hồ sơ môn học; thẻ nháp xuất hiện ở màn Thẻ ôn |
| Quy tắc | Mọi trích dẫn phải trỏ tới slide hoặc ảnh có thật; đáp án câu kiểm tra không được gửi về ứng dụng trước khi người học trả lời; không cho kết thúc buổi khi còn bước chưa được kiểm tra |

### 2.3.5 Đặc tả use case "Tải tài liệu môn học"

**Bảng 2.5** Đặc tả use case Tải tài liệu môn học

| Mục | Nội dung |
|---|---|
| Mã, tên | UC-05 Tải tài liệu môn học |
| Tác nhân | Người học |
| Tiền điều kiện | Đã có môn học loại Đầy đủ với ít nhất một tuần/chương |
| Luồng chính | 1. Người học chọn tuần/chương và chọn tệp PDF hoặc PPTX từ iPhone. 2. Ứng dụng tải tệp lên máy chủ. 3. Máy chủ đưa tệp vào hàng đợi xử lý nền. 4. Tiến trình xử lý chuyển PPTX sang PDF, tách từng trang thành ảnh và trích chữ; trang dạng ảnh quét được nhận dạng chữ bằng Tesseract. 5. Tài liệu chuyển sang trạng thái sẵn sàng; người học xem được từng slide. |
| Luồng thay thế | 2a. Mất mạng: tệp chờ trong hàng đợi tải lên trên máy. 4a. Tệp hỏng hoặc không hỗ trợ: tài liệu chuyển sang trạng thái lỗi, người học được thông báo và có thể tải lại. |
| Hậu điều kiện | Các slide có ảnh và chữ, sẵn sàng để khớp ảnh chụp và sinh thẻ |

Giới hạn kích thước tệp mặc định là 50 MB, cấu hình bằng biến môi trường `MAX_DECK_UPLOAD_BYTES`.

### 2.3.6 Đặc tả use case "Chia sẻ môn học trong nhóm"

**Bảng 2.6** Đặc tả use case Chia sẻ môn học trong nhóm

| Mục | Nội dung |
|---|---|
| Mã, tên | UC-06 Chia sẻ môn học trong nhóm |
| Tác nhân | Người học (người chia sẻ); Thành viên nhóm (người xem); Chủ máy chủ |
| Tiền điều kiện | Người chia sẻ và người xem có tài khoản trên cùng một máy chủ; chủ máy chủ đang mở tính năng chia sẻ môn học |
| Luồng chính | 1. Người chia sẻ mở một môn học loại Đầy đủ hoặc Ghi chép ảnh và bật Chia sẻ với máy chủ. 2. Môn học xuất hiện trong mục Được chia sẻ của mọi thành viên khác trên máy chủ. 3. Thành viên mở môn học và xem các tuần/chương, tài liệu, slide và thẻ ôn đã duyệt của môn đó. |
| Luồng thay thế | 1a. Người chia sẻ tắt chia sẻ hoặc lưu trữ môn học: môn học không còn hiển thị với các thành viên. 1b. Chủ máy chủ tắt tính năng chia sẻ trên toàn máy chủ hoặc ẩn một môn học: môn học không còn hiển thị. |
| Hậu điều kiện | Thành viên xem được môn học ở chế độ chỉ đọc, không sửa và không xoá được |
| Quy tắc | Chỉ tài liệu, slide và thẻ đã duyệt được chia sẻ. Ảnh chụp, chữ nhận dạng, dữ liệu gia sư và lịch sử ôn tập không bao giờ được chia sẻ. Môn Gia sư tự do không chia sẻ được. Một môn học không chia sẻ được hiển thị như "không tồn tại" với người khác |

## 2.4 Yêu cầu phi chức năng

**Bảng 2.7** Yêu cầu phi chức năng

| Mã | Nhóm | Yêu cầu | Cách đáp ứng |
|---|---|---|---|
| NFR-01 | Hoạt động ngoại tuyến | Ôn tập, xác nhận ảnh và hàng đợi tải lên hoạt động khi không có mạng | Cơ sở dữ liệu SQLite trên máy và hàng đợi đồng bộ (outbox) |
| NFR-02 | Tương thích | Chạy trên iOS 16.4 trở lên; AI trên máy cần iOS 26 trở lên | Kiểm tra khả năng của thiết bị; lựa chọn không hỗ trợ bị khoá kèm lý do |
| NFR-03 | Quyền riêng tư | Ảnh gốc không rời iPhone theo mặc định; chỉ gửi phần chữ đã nhận dạng | Nhận dạng chữ trên máy; nhận dạng trên máy chủ là lựa chọn chủ động và không lưu ảnh |
| NFR-04 | Bảo mật | Khoá API của người học được bảo vệ | Mã hoá AES-256-GCM, chỉ ghi không đọc lại, chặn yêu cầu tới địa chỉ nội bộ (SSRF) |
| NFR-05 | Bảo mật | Xác thực và phân quyền | JWT với access token và refresh token xoay vòng, giới hạn tần suất yêu cầu, kiểm tra quyền sở hữu ở mọi truy vấn |
| NFR-06 | Quyền riêng tư | Người học xoá được toàn bộ dữ liệu của mình | Xoá tài khoản xoá dây chuyền dữ liệu và tệp; đổi tài khoản xoá bộ nhớ đệm trên máy |
| NFR-07 | Độ bền | Buổi gia sư không mất dữ liệu khi có sự cố | Mọi sự kiện được lưu theo số thứ tự; khôi phục bằng phát lại |
| NFR-08 | Hiệu năng | Xử lý tài liệu không chặn ứng dụng | Xử lý nền bằng hàng đợi BullMQ `[Cần số liệu: thời gian xử lý một tài liệu 30 trang]` |
| NFR-09 | Khả năng tiếp cận | Dùng được với trình đọc màn hình; vùng chạm đủ lớn | Nhãn trợ năng, nút tối thiểu 44 pt |
| NFR-10 | Ngôn ngữ | Hỗ trợ tiếng Việt và tiếng Anh | Giao diện hai ngôn ngữ; so khớp không phân biệt dấu; nhận dạng chữ tiếng Việt |
| NFR-11 | Triển khai | Một nhóm nhỏ tự vận hành được | Toàn bộ máy chủ chạy bằng Docker Compose; HTTPS qua Caddy hoặc Tailscale |


Chương này đã xác định bốn tác nhân, mười nhóm chức năng và sáu use case trọng tâm của hệ thống. Hai quy trình nghiệp
vụ chính cho thấy cách các chức năng nối thành một vòng học: từ ảnh chụp trên lớp đến thẻ ôn, và từ buổi gia sư trở
lại lịch ôn. Các yêu cầu phi chức năng tập trung vào hoạt động ngoại tuyến, quyền riêng tư và khả năng tự vận hành.
Chương 3 sẽ trình bày các công nghệ được lựa chọn để đáp ứng những yêu cầu này.

# CHƯƠNG 3. CÔNG NGHỆ SỬ DỤNG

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
  chạy hoàn toàn trên thiết bị, không cần mạng [27]. Ứng dụng ưu tiên tiếng Việt rồi tiếng Anh nếu thiết bị hỗ trợ,
  và bật sửa lỗi ngôn ngữ. Nhờ vậy, chỉ phần chữ được gửi lên máy chủ. `[Cần kiểm tra: phiên bản iOS đầu tiên hỗ trợ
  tiếng Việt trong Vision, trong tài liệu Apple Developer]`
- **Tesseract trên máy chủ** cho trang PDF dạng ảnh quét khi tải tài liệu, với dữ liệu ngôn ngữ tiếng Việt và tiếng
  Anh [28]. Khi độ tin cậy thấp hoặc đọc được quá ít chữ, máy chủ có thể nhờ một mô hình ngôn ngữ đọc lại nếu chủ máy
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
Models (iOS 26 trở lên) [29]. Đầu ra của mô hình được ràng buộc theo lược đồ JSON. Máy chủ kiểm tra trích đoạn nguồn
của mỗi thẻ có thật trong chữ nguồn, gắn cờ cảnh báo nếu không khớp, loại thẻ trùng, và luôn lưu thẻ ở trạng thái
nháp. Phương án chỉ dùng một nhà cung cấp đơn giản hơn nhưng buộc mọi người học gửi dữ liệu tới cùng một dịch vụ.

### 3.4.2 Gia sư qua công cụ dòng lệnh và Model Context Protocol

**Yêu cầu giải quyết.** Gia sư cần dạy theo một khung sư phạm cố định (UC-04), thay vì để mô hình tự do hội thoại.

**Phương án thay thế.** (i) Gọi API hội thoại và mô tả phương pháp dạy trong lời nhắc; (ii) dùng tính năng gọi hàm
(function calling) của từng nhà cung cấp; (iii) chạy công cụ dòng lệnh của mô hình và chỉ cấp cho nó các công cụ do hệ
thống định nghĩa qua Model Context Protocol.

**Lựa chọn.** Đồ án chọn phương án (iii). Gia sư chạy bằng công cụ dòng lệnh Claude hoặc Codex trên máy chủ, đăng nhập
bằng gói thuê bao của chủ máy chủ. Mọi công cụ có sẵn của công cụ dòng lệnh (chạy lệnh, đọc ghi tệp, truy cập web) bị
tắt. Mô hình chỉ gọi được 9 công cụ của StudySnap qua Model Context Protocol (MCP) [30]: `probe`, `probe_done`,
`ask_pref`, `prefs_done`, `plan_init`, `explain`, `quiz`, `mark_node` và `finish`. Máy chủ kiểm tra từng lời gọi, như
đúng pha, lộ trình hợp lệ, nguồn trích dẫn có thật, trước khi đẩy sự kiện tới ứng dụng qua Server-Sent Events. Nhờ vậy,
khung sư phạm được bảo đảm bằng mã nguồn chứ không chỉ bằng lời nhắc. MCP là giao thức mở, nên cùng một tập công cụ
dùng được với nhiều mô hình. Chi tiết được trình bày ở Chương 5.

### 3.4.3 Lộ trình học dạng đồ thị có hướng không chu trình

Lộ trình do gia sư lập là một đồ thị có hướng không chu trình (DAG) gồm 1 đến 16 bước, mỗi bước có thể phụ thuộc vào
các bước trước. Máy chủ kiểm tra khoá không trùng, phụ thuộc tồn tại và không có chu trình bằng duyệt theo chiều sâu:
một nút đang được thăm mà gặp lại nghĩa là có chu trình [31]. Ứng dụng vẽ lộ trình theo tầng, trong đó tầng của một
nút bằng độ dài đường phụ thuộc dài nhất dẫn tới nút đó.

## 3.5 Thuật toán lập lịch ôn tập

**Yêu cầu giải quyết.** Lịch ôn cần dựa trên hiệu ứng ôn giãn cách (mục 1.3.2), tính được ngay trên máy khi không có
mạng (NFR-01) và dễ giải thích cho người học.

Như đã trình bày ở mục 1.3.2, đường cong quên của Ebbinghaus [15], [16] cho thấy trí nhớ suy giảm nhanh ngay sau khi học, nên lần ôn đầu tiên cần đến sớm và các lần ôn sau có thể giãn dần.

**Phương án thay thế.** Hệ thống hộp của Leitner chia thẻ vào các hộp, thẻ nhớ được lên hộp có khoảng ôn dài hơn, thẻ
quên về hộp đầu [32]. Thuật toán SM-2 của SuperMemo tính khoảng ôn theo hệ số dễ được cập nhật từ điểm tự chấm 0–5
[33]. FSRS mô hình hoá xác suất nhớ bằng ba biến độ khó, độ ổn định và khả năng gợi nhớ, rồi tối ưu tham số trên lịch
sử ôn của từng người [2]; FSRS hiện được tích hợp trong Anki [1].

**Lựa chọn.** Đồ án dùng một biến thể của hệ thống Leitner có điều chỉnh theo mức tự tin:

- Bậc 0 đến 3 dùng các khoảng 1, 3, 7 và 14 ngày (người học tuỳ chỉnh được); từ bậc 4, khoảng ôn nhân đôi, tối đa
  365 ngày; bậc cao nhất là 10.
- Nhớ: thẻ lên một bậc.
- Mơ hồ: thẻ giữ bậc, hoặc tụt một bậc nếu người học đã chọn mức tự tin từ 4 trở lên; thẻ được ôn lại sau khoảng
  ôn đầu tiên (mặc định 1 ngày).
- Quên: thẻ về bậc 0; nếu người học đã tự tin từ 4 trở lên, thẻ quay lại sau 12 giờ thay vì 1 ngày, dựa trên hiệu ứng
  siêu sửa lỗi [22].

FSRS cho lịch chính xác hơn nhưng cần lịch sử ôn đủ dài để tối ưu tham số, trong khi người dùng mới chưa có dữ liệu.
Biến thể Leitner dễ giải thích và tính được hoàn toàn trên máy. Việc chuyển sang FSRS là một hướng phát triển.

## 3.6 Đồng bộ ngoại tuyến

**Yêu cầu giải quyết.** Ôn tập, xác nhận slide và tải tệp phải hoạt động khi không có mạng (NFR-01).

**Phương án thay thế.** (i) Ứng dụng chỉ chạy khi có mạng; (ii) cơ sở dữ liệu đồng bộ có sẵn như Firebase hoặc Realm;
(iii) cơ sở dữ liệu cục bộ kết hợp mẫu hàng đợi gửi đi (outbox).

**Lựa chọn.** Đồ án theo hướng phần mềm local-first, trong đó dữ liệu chính nằm trên thiết bị và đồng bộ khi có mạng
[34]. Mọi thao tác ghi khi không có mạng được lưu vào một bảng hàng đợi trong SQLite kèm khoá chống trùng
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
Internet. Khoá API của người học được mã hoá bằng AES-256-GCM [35] và chỉ hiển thị 4 ký tự cuối; địa chỉ máy chủ tuỳ
chỉnh trỏ tới mạng nội bộ bị từ chối để chặn tấn công SSRF. Ảnh slide được phục vụ qua liên kết ký bằng HMAC có hiệu
lực 300 giây. So với thuê dịch vụ đám mây quản lý sẵn, cách này giữ dữ liệu trên máy của nhóm và có chi phí gần bằng
không, đổi lại chủ máy chủ phải tự sao lưu.


Chương này đã trình bày các công nghệ được sử dụng và lý do lựa chọn. Điểm chung của các lựa chọn là ưu tiên xử lý
trên thiết bị và trên máy chủ của chính người học: nhận dạng chữ bằng Apple Vision, lịch ôn tính trên máy, dữ liệu
đồng bộ theo mẫu outbox và máy chủ tự vận hành bằng Docker. Mô hình ngôn ngữ được tích hợp qua nhiều nhà cung cấp, và
gia sư được giới hạn trong một tập công cụ có kiểm soát qua MCP. Chương 4 sẽ trình bày cách các công nghệ này được tổ
chức thành kiến trúc và thiết kế chi tiết của hệ thống.

---

# CHƯƠNG 4. THIẾT KẾ VÀ TRIỂN KHAI

Chương 3 đã trình bày các công nghệ được lựa chọn. Chương 4 trình bày cách các công nghệ đó được tổ chức thành một hệ
thống hoàn chỉnh. Mục 4.1 mô tả kiến trúc. Mục 4.2 và 4.3 trình bày thiết kế trải nghiệm học tập và thiết kế giao
diện, là phần đặc thù của một sản phẩm công nghệ giáo dục. Mục 4.4 và 4.5 trình bày thiết kế lớp và cơ sở dữ liệu.
Các mục 4.6 đến 4.9 trình bày kết quả xây dựng, kiểm thử, triển khai và đánh giá với người dùng, trong đó StudySnap được so sánh với việc học bằng chatbot AI.

## 4.1 Thiết kế kiến trúc

### 4.1.1 Lựa chọn kiến trúc phần mềm

Hệ thống theo kiến trúc khách–chủ (client–server), trong đó ứng dụng khách được thiết kế theo hướng local-first: ứng
dụng giữ bản sao dữ liệu cần cho việc ôn tập và vẫn hoạt động khi mất kết nối. Máy chủ theo kiến trúc phân tầng trong
từng mô-đun của NestJS, gồm tầng điều khiển (controller) nhận yêu cầu HTTP và kiểm tra dữ liệu vào, tầng dịch vụ
(service) chứa nghiệp vụ, và tầng truy cập dữ liệu qua Prisma. Các tác vụ chậm được tách sang một tiến trình xử lý nền
giao tiếp với API qua hàng đợi, theo mẫu producer–consumer.

Kiến trúc phân tầng được chọn thay cho kiến trúc microservice vì hệ thống do một nhóm nhỏ tự vận hành trên một máy;
tách nhiều dịch vụ sẽ làm tăng chi phí vận hành mà không mang lại lợi ích về khả năng mở rộng ở quy mô này. Việc tách
riêng tiến trình xử lý nền là ngoại lệ duy nhất, vì xử lý tài liệu tiêu tốn nhiều CPU và không được làm chậm API.

Ở phía ứng dụng, mã được chia thành tầng giao diện (màn hình trong `app/` và thành phần trong `src/components`), tầng
tính năng (`src/features`), tầng nghiệp vụ thuần (`src/domain`, không phụ thuộc React hay mạng, nên kiểm thử được độc
lập), tầng dữ liệu trên máy (`src/db`), tầng hàng đợi đồng bộ (`src/queue`) và tầng gọi API (`src/api`).

`[Chèn sơ đồ: Hình 4.1 Kiến trúc tổng thể — archify/studysnap-runtime-architecture.html]`

### 4.1.2 Thiết kế tổng quan

`[Chèn sơ đồ: Hình 4.2 Biểu đồ gói]`

```plantuml
@startuml
package "Ứng dụng iPhone" {
  package "app (màn hình)" as UI
  package "features" as FEAT
  package "domain" as DOM
  package "db (SQLite)" as DB
  package "queue (outbox)" as Q
  package "api" as API
  package "modules (Swift)" as NAT
}
package "Máy chủ" {
  package "controllers" as CTRL
  package "services" as SVC
  package "tutor" as TUT
  package "ai" as AI
  package "jobs / worker" as JOB
  package "prisma" as PRI
  package "storage" as STO
}
UI ..> FEAT
FEAT ..> DOM
FEAT ..> DB
FEAT ..> Q
FEAT ..> NAT
Q ..> API
Q ..> DB
API ..> CTRL : HTTPS /v1
CTRL ..> SVC
CTRL ..> TUT
SVC ..> PRI
SVC ..> STO
SVC ..> JOB
TUT ..> AI
TUT ..> PRI
JOB ..> AI
JOB ..> PRI
JOB ..> STO
@enduml
```

Các gói phụ thuộc theo một chiều từ trên xuống. Ở ứng dụng, `domain` không phụ thuộc gói nào, nên thuật toán lập lịch
ôn và tính tiến độ được kiểm thử thuần. Gói `queue` là nơi duy nhất gọi API để ghi dữ liệu, nhờ vậy mọi thao tác ghi đều
đi qua hàng đợi và an toàn khi mất mạng. Ở máy chủ, gói `ai` che giấu sự khác biệt giữa các nhà cung cấp mô hình; gói
`tutor` điều phối buổi gia sư; gói `jobs` chạy trong tiến trình xử lý nền.

### 4.1.3 Thiết kế chi tiết gói

**Bảng 4.1** Các mô-đun máy chủ

| Mô-đun | Nhiệm vụ |
|---|---|
| auth | Đăng ký, đăng nhập, cấp và xoay vòng token, xoá tài khoản |
| courses | Môn học, tuần/chương, ngày thi, chia sẻ |
| decks, slides | Tải tài liệu, xử lý thành slide, so khớp ảnh với slide |
| captures | Ảnh chụp, nhận dạng chữ trên máy chủ, xác nhận slide |
| cards | Thẻ ôn, duyệt thẻ, đồng bộ lượt ôn |
| ai, ai-provider | Cổng chung tới các mô hình ngôn ngữ; khoá API của người học |
| tutor | Buổi gia sư: pha, lộ trình, hồ sơ người học, sự kiện |
| shared | Đọc môn học được chia sẻ (chỉ đọc) |
| jobs | Hàng đợi xử lý tài liệu và sinh thẻ |
| storage | Đọc ghi tệp trên MinIO, liên kết ký |
| admin, status | Trang quản trị và trang trạng thái vận hành |

`[Chèn sơ đồ: Hình 4.3 Thiết kế chi tiết gói tutor — vẽ theo 4.4.1]`

## 4.2 Thiết kế trải nghiệm học tập

### 4.2.1 Nguyên tắc thiết kế

Từ cơ sở lý thuyết ở mục 1.3, sản phẩm theo ba nguyên tắc:

1. **Người học là người quyết định.** AI đề xuất, người học xác nhận: hệ thống không tự gắn ảnh vào slide, thẻ do AI tạo
   chỉ là bản nháp, và mọi thẻ đều mở được nguồn.
2. **Nhớ lâu quan trọng hơn đọc nhiều.** Mọi tính năng hướng tới gợi nhớ chủ động và ôn giãn cách, không hướng tới việc
   tích trữ thêm tài liệu.
3. **Riêng tư và không phụ thuộc mạng.** Ảnh không rời máy theo mặc định, ôn được khi không có mạng, dữ liệu nằm trên
   máy chủ của người học.

Các nguyên tắc này đôi khi mâu thuẫn, và thiết kế phải cân nhắc:

- **Tự động hoá và quyền quyết định.** Tự gắn ảnh vào slide nhanh hơn nhưng gắn sai sẽ làm thẻ sai nguồn. Thiết kế chọn
  luôn để người học xác nhận, và giảm công sức bằng cách đưa ra một gợi ý cùng ba lựa chọn để chỉ cần một chạm.
- **Tốc độ và chất lượng thẻ.** Đưa thẻ AI thẳng vào lịch ôn sẽ nhanh, nhưng thẻ sai hoặc thừa làm loãng việc ôn. Thiết
  kế chọn thẻ nháp cần duyệt, và giữ thao tác duyệt ở ba nút Duyệt, Sửa, Bỏ.
- **Gia sư mạnh và quyền riêng tư.** Gia sư cần mô hình ngôn ngữ lớn nên phải chạy trên máy chủ và gửi chữ của tài liệu
  tới nhà cung cấp mô hình. Thiết kế để gia sư là tính năng chủ động bật, chỉ gửi chữ chứ không gửi ảnh, và màn AI nói
  rõ dữ liệu nào đi đâu.
- **Dẫn dắt và linh hoạt.** Khung pha bảo đảm buổi học có kiểm tra, nhưng người học không hỏi tự do giữa buổi được.
- **Động lực và áp lực.** Sản phẩm không có bảng xếp hạng, vì so sánh với bạn có thể gây áp lực cho người học yếu và
  không phù hợp với nhóm nhỏ dùng chung máy chủ. `[Chủ dự án xác nhận: bỏ bảng xếp hạng là chủ ý]`

### 4.2.2 Năm phút đầu tiên

Thiết lập lần đầu gồm năm bước có thanh tiến trình, mỗi bước chỉ hỏi một việc: chào mừng, địa chỉ máy chủ, đăng nhập,
cách AI soạn thẻ, môn học đầu tiên. Bước khó nhất với người không rành kỹ thuật là kết nối máy chủ, nên ứng dụng kiểm
tra kết nối ngay và giải thích lỗi bằng lời thường, ví dụ "Bật Tailscale trên cả iPhone và máy chủ", thay vì một thông
báo lỗi mạng chung chung. Sau thiết lập, người học thấy màn Hôm nay với thẻ "Việc tiếp theo" và danh sách "Bắt đầu"
gồm năm việc: tạo môn, tải tài liệu, chụp ảnh đầu tiên, duyệt thẻ nháp, ôn lượt đầu. Mục tiêu là người học đi hết một
vòng học ngay trong phiên đầu tiên.

### 4.2.3 Vòng lặp học tập

Vòng lặp hằng ngày có bốn nhịp. **Thu thập:** trên lớp, người học chụp bảng; ảnh được đọc chữ trên máy và gắn vào slide
người học chọn. **Chuyển hoá:** AI soạn vài thẻ nháp từ ảnh và slide; buổi tối người học duyệt. **Luyện tập:** khi có
thẻ đến hạn, thông báo nhắc người học ôn một phiên tối đa 10 thẻ, mỗi thẻ phải tự nhớ và chọn mức tự tin trước khi
lật. **Phản hồi:** kết quả tự chấm thay đổi lịch ôn ngay; thẻ hay quên hiện ở màn Hiệu suất học.

Vòng lặp sâu hơn diễn ra theo tuần: với chương khó, người học mở một buổi gia sư. Gia sư ôn lại điểm yếu buổi trước,
thăm dò, lập lộ trình, giảng và kiểm tra từng bước, rồi viết thẻ cho chỗ còn hổng. Thẻ đó vào cùng lịch ôn, và kết quả
ôn lại trở thành đầu vào cho buổi gia sư sau.

`[Chèn sơ đồ: Hình 4.4 Vòng lặp học tập — sơ đồ "Vòng nhớ khép kín" trong product-brief.md mục 6.3]`

### 4.2.4 Hoạt động học tập và cơ chế tạo động lực

**Bảng 4.2** Các dạng hoạt động học tập

| Hoạt động | Hình thức | Đánh giá | Cơ sở lý thuyết |
|---|---|---|---|
| Ôn thẻ | Hỏi–đáp, tự nhớ rồi lật | Người học tự chấm 3 mức và chọn mức tự tin 1–5 | Gợi nhớ chủ động, hiệu chỉnh tự tin |
| Câu thăm dò của gia sư | Trắc nghiệm hoặc tự luận | Xác định điểm xuất phát | Kiểm tra trước khi học |
| Câu đoán trước của gia sư | Trắc nghiệm 2–5 lựa chọn hoặc tự luận ngắn | Không chấm, dùng để kích hoạt kiến thức | Kiểm tra trước khi học |
| Câu kiểm tra của gia sư | Trắc nghiệm hoặc tự luận, yêu cầu vận dụng | Gia sư đánh giá dựa trên đáp án ẩn, mức tự tin và phần tự giải thích | Tự giải thích, học thành thạo |
| Đánh giá cuối buổi | Mức hiểu 1–5 có mô tả | Gia sư đánh giá dựa trên kết quả kiểm tra | Mô hình người học |

Cơ chế tạo động lực gắn với mục tiêu thật thay vì điểm thưởng: chuỗi ngày học (nghỉ một ngày vẫn giữ chuỗi, để không
phạt người học vì một ngày bận), danh sách "Bắt đầu" cho người mới, và mức sẵn sàng thi, ví dụ "Thi sau 15 ngày, 24/25
thẻ chưa vững". Sản phẩm không dùng điểm thưởng, huy hiệu hay bảng xếp hạng.

## 4.3 Thiết kế giao diện

### 4.3.1 Chuẩn hoá giao diện

Ứng dụng nhắm tới màn hình iPhone dọc, từ iPhone SE (4,7 inch) tới các dòng Pro Max, hỗ trợ chế độ sáng và tối.
`[Chủ dự án xác nhận: kích thước nhỏ nhất đã thử]` Các quy ước chung:

- Năm tab cố định ở đáy: Hôm nay, Môn học, Chụp, Thẻ ôn, Ôn tập.
- Nút có ba kiểu: chính (nền màu), viền và trong suốt; vùng chạm tối thiểu 44 pt.
- Biểu tượng dùng SF Symbols của Apple để thống nhất với hệ điều hành.
- Trạng thái được báo bằng nhãn màu (trung tính, cảnh báo, lỗi), ví dụ "Cần kiểm tra: trích dẫn không khớp nguồn".
- Thông báo lỗi luôn kèm cách khắc phục bằng lời thường.
- Giao diện hai ngôn ngữ, tiếng Việt và tiếng Anh.

Bảng màu dựa trên màu xanh lá làm màu chính (#287A4D ở chế độ sáng, #79D6A1 ở chế độ tối), màu vàng làm màu nhấn (#E6B93F) và màu đỏ cho lỗi (#B53A3A).

### 4.3.2 Luồng màn hình

`[Chèn sơ đồ: Hình 4.5 Luồng màn hình]`

```plantuml
@startuml
[*] --> ChaoMung
ChaoMung --> MayChu
MayChu --> DangNhap
DangNhap --> AiSoanThe
AiSoanThe --> MonDauTien
MonDauTien --> HomNay
state "Năm tab" as Tabs {
  HomNay --> HieuSuat
  HomNay --> CaiDat
  HomNay --> ManAI
  MonHoc --> ChiTietMon
  ChiTietMon --> TuanChuong
  TuanChuong --> XemSlide
  TuanChuong --> GiaSu
  GiaSu --> LoTrinh
  Chup --> XacNhanSlide
  TheOn --> SuaThe
  OnTap --> KetThucPhien
}
@enduml
```

### 4.3.3 Wireframe các màn hình chính

`[Chèn wireframe: Hình 4.6 Hôm nay; Hình 4.7 Chụp và xác nhận slide; Hình 4.8 Ôn tập (mặt trước và mặt sau thẻ);
Hình 4.9 Gia sư (hội thoại và sơ đồ lộ trình); Hình 4.10 Hiệu suất học. Vẽ bằng Figma hoặc vẽ tay, không dùng ảnh
chụp ứng dụng.]`

Với mỗi wireframe, viết 2–3 câu giải thích quyết định thiết kế. Gợi ý cho màn Ôn tập: nút lật chỉ bật sau 3 giây để
buộc người học tự nhớ; thanh mức tự tin đặt trước nút lật để người học nêu dự đoán trước khi biết đáp án.

## 4.4 Thiết kế lớp

### 4.4.1 Các lớp chủ đạo

**TutorService** (máy chủ, `server/src/tutor/tutor.service.ts`) điều phối buổi gia sư.

| Phương thức | Mô tả |
|---|---|
| `create(actor, {weekId, goal})` | Tạo buổi học, gói tài liệu và hồ sơ người học, khởi động tiến trình gia sư |
| `answer(actor, sessionId, answer)` | Nhận câu trả lời của người học, chuyển cho gia sư |
| `end(actor, sessionId)` | Dừng buổi, cho gia sư 90 giây để đánh giá |
| `resume(actor, sessionId)` | Khởi động lại tiến trình gia sư và phát lại nhật ký sự kiện |
| `subscribe(actor, sessionId, afterSeq, send)` | Đăng ký nhận sự kiện từ số thứ tự `afterSeq` (Server-Sent Events) |
| `prepareTool(sessionId, tool, args)` (riêng tư) | Kiểm tra lời gọi công cụ của gia sư theo pha và dữ liệu trước khi chấp nhận |

**Hàm chuyển pha `nextPhase`** (`server/src/tutor/phases.ts`) nhận pha hiện tại, tên công cụ và tham số, trả về pha mới
hoặc lỗi nếu công cụ không được phép ở pha đó. Hàm thuần này là nơi duy nhất định nghĩa thứ tự pha.

**Mô-đun so khớp** (`server/src/slides/text-matching.ts`) gồm `tokenize`, `scoreTextMatch`, `rankSlides` và
`matchConfidence`, cài đặt thuật toán ở mục 3.3.

**Mô-đun lập lịch ôn** (`client/src/domain/card-review.ts`) gồm `cardInterval(step, intervals)` và
`reviewCard(card, rating, confidence, now, intervals)`, cài đặt thuật toán ở mục 3.5, chạy hoàn toàn trên máy.

`[Chèn sơ đồ: Hình 4.11 Biểu đồ lớp gói tutor]`

```plantuml
@startuml
class TutorController
class TutorService {
  +create(actor, input)
  +answer(actor, sessionId, answer)
  +end(actor, sessionId)
  +resume(actor, sessionId)
  +subscribe(actor, sessionId, afterSeq, send)
  -prepareTool(sessionId, tool, args)
  -buildPack(ownerId, week)
}
class "phases.nextPhase()" as Phases
class "plan-graph" as PlanGraph
class LearnerProfile
class ContextPack
interface TutorRuntime
class ClaudeTutorRuntime
class CodexTutorRuntime
class TutorRuntimeRegistry
class PrismaService
TutorController --> TutorService
TutorService ..> Phases
TutorService ..> PlanGraph
TutorService ..> LearnerProfile
TutorService ..> ContextPack
TutorService --> TutorRuntimeRegistry
TutorRuntimeRegistry o-- TutorRuntime
ClaudeTutorRuntime ..|> TutorRuntime
CodexTutorRuntime ..|> TutorRuntime
TutorService --> PrismaService
@enduml
```

Giao diện `TutorRuntime` có hai cài đặt, `ClaudeTutorRuntime` và `CodexTutorRuntime`. `TutorRuntimeRegistry` chọn cài đặt theo thiết lập mặc định của chủ máy chủ, nên có thể thêm mô hình khác mà không sửa `TutorService`.

### 4.4.2 Biểu đồ trình tự

**Chụp bài và xác nhận slide.** `[Chèn sơ đồ: Hình 4.12]`

```plantuml
@startuml
actor "Người học" as U
participant "Ứng dụng" as App
participant "Apple Vision" as V
participant "Hàng đợi (SQLite)" as Q
participant "API" as S
participant "Hàng đợi việc nền" as J
participant "Mô hình ngôn ngữ" as L
U -> App : Chụp ảnh
App -> V : Nhận dạng chữ
V --> App : Chữ trong ảnh
App -> Q : Lưu ảnh chụp chờ gửi
Q -> S : Gửi chữ và thông tin ảnh
S -> S : So khớp với slide của tuần
S --> App : 1 gợi ý + 3 lựa chọn, mức tin cậy
U -> App : Chọn slide
App -> Q : Lưu xác nhận
Q -> S : Gửi xác nhận
S -> J : Tạo việc sinh thẻ
J -> L : Chữ ảnh + chữ slide
L --> J : Thẻ theo lược đồ JSON
J -> J : Kiểm tra trích đoạn, loại trùng
J --> S : Lưu thẻ nháp
@enduml
```

**Một lượt trong buổi gia sư.** `[Chèn sơ đồ: Hình 4.13]`

```plantuml
@startuml
actor "Người học" as U
participant "Ứng dụng" as App
participant "TutorService" as T
participant "CLI gia sư" as C
database "TutorEvent" as E
U -> App : Trả lời câu kiểm tra
App -> T : answer(sessionId, answer)
T -> C : Chuyển câu trả lời
C -> T : Gọi công cụ explain / quiz / mark_node (MCP)
T -> T : nextPhase() và kiểm tra dữ liệu
alt hợp lệ
  T -> E : Lưu sự kiện với số thứ tự mới
  T --> App : Đẩy sự kiện (SSE)
else sai pha hoặc nguồn không tồn tại
  T --> C : Trả lỗi để gia sư gọi lại
end
@enduml
```

**Đồng bộ lượt ôn ngoại tuyến.** `[Chèn sơ đồ: Hình 4.14]`

```plantuml
@startuml
actor "Người học" as U
participant "Màn Ôn tập" as R
participant "card-review (domain)" as D
database "SQLite" as DB
participant "card-review-sync" as Sy
participant "API" as S
U -> R : Chọn mức tự tin, tự chấm
R -> D : reviewCard(card, rating, confidence)
D --> R : Bậc mới, ngày ôn kế tiếp
R -> DB : Lưu thẻ và lượt ôn (deviceEventId)
... Khi có mạng ...
Sy -> DB : Đọc lượt ôn chưa gửi
Sy -> S : POST /reviews/sync
S -> S : Bỏ qua deviceEventId đã nhận
S --> Sy : Kết quả
Sy -> DB : Đánh dấu đã gửi
@enduml
```

### 4.4.3 Biểu đồ trạng thái

`[Chèn sơ đồ: Hình 4.15 Trạng thái thẻ ôn và pha gia sư]`

```plantuml
@startuml
state "Thẻ ôn" as Card {
  [*] --> DRAFT
  DRAFT --> ACCEPTED : Duyệt / Lưu và duyệt
  DRAFT --> REJECTED : Bỏ
  ACCEPTED --> REJECTED : Bỏ sau này
}
state "Buổi gia sư" as Tutor {
  [*] --> PROBE
  PROBE --> PREFS : probe_done
  PREFS --> PLAN : prefs_done
  PLAN --> TEACH : plan_init
  TEACH --> DONE : finish (mọi bước đã kiểm tra)
}
@enduml
```

Mỗi bước của lộ trình có năm trạng thái: chưa biết (UNKNOWN), lung lay (SHAKY), đã biết (KNOWN), đã giảng (TAUGHT) và đã kiểm tra (CHECKED).

## 4.5 Thiết kế cơ sở dữ liệu

Máy chủ dùng PostgreSQL với 17 bảng, nhóm thành bốn cụm:

- **Người dùng và bảo mật:** `User`, `Session` (refresh token theo họ token để phát hiện dùng lại), `UserAiProvider`
  (khoá API đã mã hoá: bản mã, IV, tag và 4 ký tự cuối), `AuditLog`, `IdempotencyRecord`, `ServerSetting`.
- **Nội dung môn học:** `Course` (loại môn, cách chia, ngày thi, cờ chia sẻ), `Week`, `Deck` (tệp tài liệu, trạng thái
  xử lý), `Slide` (chữ, nguồn chữ, ảnh và ảnh thu nhỏ).
- **Học tập:** `Capture` (chữ nhận dạng, điểm khớp, trạng thái khớp, slide đã xác nhận), `Card` (hai mặt, trích đoạn
  nguồn, trạng thái, cờ cảnh báo, bậc và ngày ôn kế tiếp), `CardReview` (mức tự tin, kết quả, bậc trước và sau, mã
  sự kiện trên thiết bị để chống trùng).
- **Gia sư và việc nền:** `TutorSession` (pha, trạng thái, mô hình, số token, chi phí, sở thích, đánh giá),
  `TutorEvent` (sự kiện có số thứ tự để phát lại), `TutorPlanNode` (bước lộ trình, phụ thuộc, trạng thái),
  `ProcessingJob` (việc nền có khoá chống trùng).

Ảnh chụp gốc không có trong cơ sở dữ liệu máy chủ; bảng `Capture` chỉ lưu chữ và kết quả khớp. Phía ứng dụng dùng SQLite
để lưu bộ nhớ đệm thẻ, ảnh chụp, hàng đợi gửi đi và nhật ký ôn.

`[Chèn sơ đồ: Hình 4.16 ERD các bảng chính — archify/studysnap-database-erd.html; ERD đầy đủ đưa vào Phụ lục]`

```plantuml
@startuml
hide circle
entity User
entity Course
entity Week
entity Deck
entity Slide
entity Capture
entity Card
entity CardReview
entity TutorSession
entity TutorEvent
entity TutorPlanNode
User ||--o{ Course
Course ||--o{ Week
Week ||--o{ Deck
Deck ||--o{ Slide
Week ||--o{ Capture
Slide |o--o{ Capture
Week ||--o{ Card
Capture |o--o{ Card
Slide |o--o{ Card
Card ||--o{ CardReview
User ||--o{ TutorSession
Week ||--o{ TutorSession
TutorSession ||--o{ TutorEvent
TutorSession ||--o{ TutorPlanNode
@enduml
```

## 4.6 Xây dựng ứng dụng

### 4.6.1 Thư viện và công cụ sử dụng

**Bảng 4.3** Thư viện và công cụ sử dụng

| Mục đích | Công cụ | Phiên bản |
|---|---|---|
| Ngôn ngữ | TypeScript; Swift (mô-đun gốc) | 6.0; `[Cần kiểm tra: Swift]` |
| Khung ứng dụng | Expo SDK; React Native; React | 57; 0.86.3; 19.2.3 |
| Điều hướng | Expo Router | 57 |
| CSDL trên máy | expo-sqlite | 57 |
| Khung máy chủ | NestJS | 11.2 |
| ORM, CSDL | Prisma; PostgreSQL | 6.19.3; 16 |
| Hàng đợi | BullMQ; Redis | 6.5; 7.4 |
| Lưu tệp | MinIO; AWS SDK S3 | `[Cần kiểm tra]`; 3.x |
| Gia sư | Model Context Protocol SDK | 1.32 |
| Kiểm tra dữ liệu | zod; class-validator | 4.1; 0.14 |
| Xử lý ảnh | sharp | 0.35 |
| Quản lý gói | pnpm | 10.19.0 |
| Môi trường chạy | Node.js | 22 |
| IDE, build iOS | Xcode `[Cần kiểm tra: phiên bản]`; VS Code | |
| Triển khai | Docker Compose; Caddy; Tailscale | `[Cần kiểm tra]` |

### 4.6.2 Kết quả đạt được

Sản phẩm gồm hai thành phần đóng gói: ứng dụng iPhone (bản development build) và bộ máy chủ chạy bằng Docker Compose
(API, tiến trình xử lý nền, PostgreSQL, Redis, MinIO), kèm trang quản trị web và kịch bản cài đặt.

**Bảng 4.4** Thống kê mã nguồn (đếm ngày 06/12/2026, chỉ tính mã TypeScript và Swift, không tính thư viện)

| Thành phần | Số tệp | Số dòng |
|---|---|---|
| Máy chủ (`server/src`) | 186 | 16.449 |
| Ứng dụng, tầng logic (`client/src`) | 169 | 9.262 |
| Ứng dụng, màn hình (`client/app`) | 28 | 4.694 |
| Mô-đun gốc Swift (`client/modules`) | 2 | 296 |
| Tổng | 385 | 30.701 |

Ngoài ra: 17 bảng dữ liệu, 18 migration, 74 đường dẫn API trong hợp đồng OpenAPI, 92 tệp kiểm thử.
`[Cần số liệu: dung lượng tệp IPA và dung lượng ảnh Docker]`

### 4.6.3 Minh hoạ các chức năng chính

Phần này dùng ảnh chụp ứng dụng thật. Ảnh nên chụp sau 1–2 tuần dùng với môn học thật, để màn hình có lịch sử ôn và số
liệu, không phải màn hình trống.

**Ôn tập.** Màn ôn hiện câu hỏi, thanh chọn mức tự tin 1–5 và nút lật chỉ bật sau 3 giây. Lật thẻ hiện đáp án, trích
đoạn nguồn, nút mở slide gốc và ba nút Nhớ, Mơ hồ, Quên. Sau 10 thẻ, ứng dụng mời ôn tiếp hoặc luyện lại các thẻ vừa
quên. `[Chèn ảnh: mặt trước thẻ khi đang chọn mức tự tin]` `[Chèn ảnh: mặt sau thẻ, hiện nguồn slide]`

**Chụp bài và xác nhận slide.** Sau khi chụp, màn xác nhận hiện slide gợi ý kèm mức tin cậy và ba lựa chọn khác; nếu
slide gợi ý nằm ngoài tuần đang chọn, ứng dụng ghi rõ "Ở Chương N". Người học chọn một slide hoặc "Không gắn".
`[Chèn ảnh: màn xác nhận với ảnh bảng thật]`

**Duyệt thẻ nháp.** Mục Nháp của màn Thẻ ôn hiện từng thẻ với nguồn gốc và cảnh báo nếu trích dẫn không khớp nguồn.
`[Chèn ảnh: mục Nháp có một thẻ bị cảnh báo và một thẻ bình thường]`

**Gia sư AI.** `[Chèn ảnh: người học trả lời sai, gia sư chỉ ra chỗ nhầm dựa trên phần tự giải thích]`
`[Chèn ảnh: sơ đồ lộ trình giữa buổi, các bước ở nhiều trạng thái]` `[Chèn ảnh: màn tổng kết buổi với đánh giá và thẻ nháp]`

**Hôm nay và Hiệu suất học.** `[Chèn ảnh: Hôm nay có thẻ đến hạn và lịch tháng]` `[Chèn ảnh: Hiệu suất học của một môn:
tỉ lệ nhớ 8 tuần, thẻ hay quên, sẵn sàng thi]`

**Màn AI, thiết lập lần đầu và trang quản trị.** `[Chèn ảnh: màn AI; một bước thiết lập có lời khuyên kết nối; trang
quản trị]`

## 4.7 Kiểm thử

### 4.7.1 Kỹ thuật kiểm thử

Dự án dùng ba mức kiểm thử. **Kiểm thử đơn vị** cho các hàm thuần như lập lịch ôn, so khớp slide, chuyển pha gia sư,
kiểm tra lộ trình, mã hoá khoá API. **Kiểm thử tích hợp** cho các dịch vụ máy chủ với cơ sở dữ liệu thật, như quyền sở
hữu, chặn SSRF, chia sẻ môn học. **Kiểm thử hệ thống thủ công** trên iOS Simulator và qua HTTP với máy chủ Docker thật.
Các ca kiểm thử đơn vị được thiết kế theo kỹ thuật phân lớp tương đương và giá trị biên, ví dụ với lập lịch ôn: mức tự
tin 3 và 4 (biên của quy tắc 12 giờ), bậc 3 và 4 (biên giữa khoảng cố định và nhân đôi), bậc tối đa 10 và khoảng tối
đa 365 ngày.

Kết quả kiểm thử tự động gần nhất (05/12/2026): máy chủ 401/401 ca đạt, ứng dụng 201/201 ca đạt, kiểm tra kiểu toàn bộ
mã nguồn đạt. `[Cần số liệu: chạy lại pnpm test ngay trước khi nộp và cập nhật số ca]`

### 4.7.2 Ca kiểm thử chức năng chính

**Bảng 4.5** Ca kiểm thử cho lập lịch ôn (kiểm thử đơn vị)

| Mã | Đầu vào | Kết quả mong đợi |
|---|---|---|
| TC-R1 | Bậc 2, Nhớ, tự tin 3 | Lên bậc 3, ôn sau 14 ngày |
| TC-R2 | Bậc 3, Quên, tự tin 3 | Về bậc 0, ôn sau 1 ngày |
| TC-R3 | Bậc 3, Quên, tự tin 4 | Về bậc 0, ôn sau 12 giờ |
| TC-R4 | Bậc 2, Mơ hồ, tự tin 4 | Xuống bậc 1, ôn sau 1 ngày |
| TC-R5 | Bậc 10, Nhớ | Giữ bậc 10, khoảng ôn không vượt 365 ngày |

Các giá trị mong đợi được tính từ `client/src/domain/card-review.ts` với khoảng ôn mặc định 1, 3, 7, 14 ngày.

**Bảng 4.6** Ca kiểm thử hệ thống đã chạy

| Mã | Chức năng | Môi trường | Kết quả |
|---|---|---|---|
| TC-01 | Thiết lập lần đầu đủ 5 bước với máy chủ thật | iOS Simulator (iPhone 17) | Đạt (05/12) |
| TC-02 | Hôm nay hiện thẻ đến hạn và lịch tháng | iOS Simulator | Đạt (05/12) |
| TC-03 | Nhận dạng chữ trên máy chủ với ảnh tiếng Việt; tệp PDF bị từ chối (400) | HTTP | Đạt (17/11) |
| TC-04 | Hai buổi gia sư Claude thật; buổi 2 mở đầu đúng điểm yếu của buổi 1 | Docker, Claude CLI | Đạt (19/11) |
| TC-05 | Nhận dạng trang quét bằng Tesseract, dự phòng bằng mô hình khi tin cậy dưới 50 | Docker | Đạt (23/11) |
| TC-06 | Khớp ảnh không dấu ra đúng trang của chương khác | Docker | Đạt (23/11) |
| TC-07 | Ảnh qua liên kết ký với localhost, LAN, Tailscale; liên kết bị sửa trả 403 | HTTP | Đạt (29/11) |
| TC-08 | Hiệu suất học theo môn | iOS Simulator | Đạt (05/12) |
| TC-09 | Trang quản trị 6 tab ở độ rộng 1280 px và 390 px; sai quyền trả 401/403 | HTTP, trình duyệt headless | Đạt (05/12) |

### 4.7.3 Tổng kết và phần chưa kiểm chứng

Các chức năng chính đã đạt ở mức kiểm thử tự động và kiểm thử hệ thống trên Simulator. Những phần sau chưa được kiểm
chứng và được ghi nhận trung thực: chạy trên iPhone thật (camera, Apple Vision, thông báo, widget, Apple Intelligence,
chuyển từ ngoại tuyến sang trực tuyến); khoá API thật của các nhà cung cấp; buổi gia sư bằng Codex; trình đọc màn hình
VoiceOver; triển khai trên máy chủ thuê.

`[Cần số liệu: kiểm thử trên ít nhất một iPhone, ghi model và phiên bản iOS]`
`[Cần số liệu: độ chính xác khớp slide top-1/top-3 trên khoảng 20 ảnh thật bằng script match-eval; tỉ lệ thẻ AI được
giữ; tỉ lệ thẻ bị cảnh báo]`
`[Cần số liệu: thời gian xử lý tài liệu 30 trang; thời gian từ lúc chụp tới khi có thẻ nháp; độ trễ lượt đầu của gia sư]`

## 4.8 Triển khai

Máy chủ được triển khai bằng Docker Compose với năm dịch vụ: API, tiến trình xử lý nền, PostgreSQL 16, Redis 7.4 và
MinIO. Có hai mô hình:

- **Tại nhà hoặc trong mạng nội bộ:** máy chủ chạy trên máy tính của một thành viên; iPhone kết nối qua mạng LAN, hoặc qua
  Tailscale khi ở xa, với HTTPS do Tailscale cấp, không cần mở cổng ra Internet.
- **Máy chủ thuê (VPS):** thêm Caddy làm reverse proxy và tự động cấp chứng chỉ HTTPS cho tên miền; có kịch bản sao lưu và
  khôi phục cơ sở dữ liệu.

Kịch bản `scripts/setup-server.sh` cài đặt cả hai mô hình. Chủ máy chủ đăng nhập công cụ gia sư và cấp quyền tại trang
`/admin`, theo dõi sức khoẻ hệ thống tại trang `/status`.

`[Chèn sơ đồ: Hình 4.17 Mô hình triển khai]`
`[Cần số liệu: cấu hình máy đã dùng để chạy thử (CPU, RAM, hệ điều hành), số người dùng thử]`

## 4.9 Đánh giá với người dùng

### 4.9.1 Mục tiêu và câu hỏi đánh giá

Đánh giá nhằm so sánh sơ bộ trải nghiệm học với StudySnap và trải nghiệm học với các chatbot AI phổ biến (ChatGPT,
Claude, Gemini) theo ba câu hỏi:

- **Q1.** Người học đánh giá điểm mạnh và điểm yếu của mỗi cách học như thế nào (bám tài liệu, kiểm tra hiểu, ghi nhớ,
  nhắc ôn, độ linh hoạt, độ tin cậy, quyền riêng tư)?
- **Q2.** Mức tự tin của người học về nội dung đã học thay đổi ra sao, và mức tự tin đó có khớp với kết quả kiểm tra
  thực tế hay không (liên hệ mục 1.3.3)?
- **Q3.** StudySnap có dễ dùng không (thang SUS), và người học có quay lại ôn nội dung đã chụp không?

### 4.9.2 Thiết kế đánh giá

**Người tham gia.** 8–15 sinh viên dùng iPhone, đang học ít nhất một môn có slide bài giảng, đã từng dùng chatbot AI để
học. `[Cần số liệu: số người tham gia thực tế, ngành, năm học]`

**Thiết kế trong cùng đối tượng (within-subject).** Mỗi người tham gia học hai phần nội dung tương đương nhau (ví dụ hai
chương của cùng một môn), một phần với StudySnap và một phần với chatbot AI mà họ quen dùng. Để tránh thứ tự ảnh hưởng
tới kết quả, một nửa số người tham gia dùng StudySnap trước, nửa còn lại dùng chatbot trước (đối trọng thứ tự,
counterbalancing).

**Quy trình.**

| Giai đoạn | Thời gian | Hoạt động |
|---|---|---|
| Chuẩn bị | Ngày 0, 20 phút | Ký đồng ý tham gia; cài StudySnap; tự đi hết danh sách "Bắt đầu" (ghi thời gian hoàn thành); hướng dẫn cách học với chatbot (được dùng mọi cách, kể cả tải slide lên) |
| Học phần A | Ngày 1–5 | Học chương A bằng cách thứ nhất, mỗi ngày tối thiểu 10 phút |
| Học phần B | Ngày 6–10 | Học chương B bằng cách thứ hai, mỗi ngày tối thiểu 10 phút |
| Kiểm tra | Ngày 12 | Bài kiểm tra ngắn 10 câu cho mỗi chương, mỗi câu kèm mức tự tin; không dùng tài liệu và AI |
| Khảo sát | Ngày 12, ngay sau bài kiểm tra | Điền phiếu Google Forms (Phụ lục B) |
| Phỏng vấn | Ngày 12–14, 15–20 phút | Phỏng vấn có quay video theo kịch bản (Phụ lục C) |

Bài kiểm tra cách ngày học cuối ít nhất hai ngày để đo ghi nhớ chứ không đo trí nhớ ngắn hạn (mục 1.3.2).
`[Chủ dự án xác nhận: môn học và hai chương dùng để thử nghiệm; người soạn 20 câu kiểm tra]`

### 4.9.3 Dữ liệu thu thập và cách phân tích

| Nguồn | Dữ liệu | Phân tích |
|---|---|---|
| Ứng dụng StudySnap | Số ảnh chụp, tỉ lệ ảnh có thẻ được duyệt, số ngày có ôn, tỉ lệ nhớ, số buổi gia sư | Thống kê mô tả theo từng người |
| Bài kiểm tra | Điểm mỗi chương; mức tự tin từng câu | So sánh điểm hai cách học; độ chênh giữa tự tin trung bình và điểm thực tế (độ hiệu chỉnh) |
| Phiếu Forms | Thang Likert 1–5 cho từng tiêu chí ở cả hai cách học; điểm SUS; câu hỏi mở | So sánh trung vị từng tiêu chí; điểm SUS trung bình; mã hoá chủ đề cho câu hỏi mở |
| Phỏng vấn | Bản ghi video và bản chép lời | Phân tích chủ đề (thematic analysis): điểm mạnh, điểm yếu, niềm tin vào AI, thói quen ôn |

Với số người tham gia nhỏ, kết quả chỉ được trình bày như đánh giá sơ bộ: dùng thống kê mô tả (trung bình, trung vị, số
người), không suy rộng và không khẳng định hiệu quả vượt trội. Nếu đủ 12 người trở lên, có thể dùng kiểm định dấu hạng
Wilcoxon cho dữ liệu cặp, kèm cảnh báo về cỡ mẫu.

### 4.9.4 Kết quả

`[Cần số liệu: Bảng 4.7 điểm trung vị từng tiêu chí của hai cách học; Hình 4.18 biểu đồ cột so sánh; điểm SUS trung bình;
Bảng 4.8 điểm kiểm tra và độ hiệu chỉnh tự tin; 3–5 trích dẫn tiêu biểu từ phỏng vấn cho mỗi chủ đề.]`

### 4.9.5 Đạo đức nghiên cứu

Người tham gia được giải thích mục đích, có quyền rút lui bất kỳ lúc nào, và đồng ý bằng văn bản trước khi bị quay video.
Dữ liệu được ẩn danh bằng mã người tham gia (P01, P02, …); video chỉ dùng để chép lời và không đưa vào báo cáo. Trích dẫn
trong báo cáo chỉ ghi mã người tham gia.


Chương này đã trình bày kiến trúc khách–chủ theo hướng local-first, thiết kế trải nghiệm học tập dựa trên cơ sở lý thuyết
ở Chương 1, thiết kế lớp và cơ sở dữ liệu, cùng kết quả xây dựng, kiểm thử và triển khai. Ba thiết kế nổi bật được nhắc
tới trong chương, gồm luồng gắn ảnh chụp với slide, gia sư AI trong khung sư phạm do máy chủ kiểm soát, và lịch ôn có
tính đến mức tự tin, sẽ được trình bày chi tiết như những đóng góp chính của đồ án trong Chương 5.

# CHƯƠNG 5. GIẢI PHÁP ĐÓNG GÓP VÀ KẾT LUẬN

Chương 4 đã trình bày thiết kế và kết quả xây dựng hệ thống. Chương 5 tập trung vào ba giải pháp mà đồ án coi là đóng
góp chính, mỗi giải pháp giải quyết một khoảng trống đã nêu ở Chương 1. Mục 5.1 trình bày gia sư AI trong khung sư phạm
do máy chủ kiểm soát. Mục 5.2 trình bày luồng gắn ảnh chụp trên lớp với slide bài giảng. Mục 5.3 trình bày lịch ôn có
tính đến mức tự tin. Hai mục cuối là kết luận và hướng phát triển.

## 5.1 Gia sư AI trong khung sư phạm do máy chủ kiểm soát

### 5.1.1 Đặt vấn đề

Dùng chatbot AI để học là cách làm phổ biến, nhưng chatbot là một ô hội thoại tự do: người học phải tự biết hỏi gì và
theo thứ tự nào, mô hình tự quyết cách dạy, và không có gì bảo đảm mô hình đã kiểm tra người học hay đã dạy đúng tài
liệu. Các chế độ học như ChatGPT Study Mode cải thiện điều này bằng lời nhắc hệ thống, nhưng người học có thể tắt chế độ
bất cứ lúc nào [6]. Nghiên cứu của Bastani và cộng sự [7] cho thấy AI không có rào chắn có thể làm giảm kết quả học,
và nghiên cứu về Khanmigo [9] cho thấy chỉ cung cấp gia sư thì người học ít dùng thực chất. Bài toán đặt ra là: làm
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
[26]), phần giảng có trích nguồn, sau đó là câu kiểm tra đòi vận dụng. Mỗi câu trả lời kèm bốn mức tự tin và phần tự
giải thích [25], để gia sư phân biệt "đúng nhưng đoán" với "sai vì hiểu nhầm". Khi người học sai, gia sư được hướng dẫn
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
lỗi sai khi tự tin là lỗi đáng sửa sớm nhất [22]. Đồng thời, việc ôn diễn ra trên xe buýt, trong giờ nghỉ, nơi thường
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

**Hoàn thiện những gì đã có.** Kiểm thử trên iPhone thật và thực hiện đánh giá với người dùng như kịch bản ở mục 4.9 và Phụ lục B, C; đo
độ chính xác so khớp và tỉ lệ thẻ được giữ; ký và phân phối ứng dụng qua TestFlight; kiểm thử với VoiceOver.

**Hướng mở rộng.**
- Thay biến thể Leitner bằng FSRS khi người học đã có đủ lịch sử ôn, giữ quy tắc điều chỉnh theo mức tự tin.
- Cho gia sư biết ngày thi và lịch ôn sắp tới để chủ động đề xuất buổi học; thêm ô hỏi tự do có kiểm soát trong buổi.
- Cho gia sư đọc được hình vẽ và công thức bằng mô hình đa phương thức, khi người học đồng ý gửi ảnh.
- Phiên bản Android và web, tận dụng mã React Native và hợp đồng OpenAPI sẵn có.
- Đồng bộ lịch sử ôn từ máy chủ về thiết bị để không mất số liệu khi cài lại ứng dụng.
- Nghiên cứu thực nghiệm có nhóm đối chứng để đo hiệu quả của vòng ôn tập và gia sư lên kết quả học tập.

# TÀI LIỆU THAM KHẢO

[1] Anki, "Deck options: FSRS," *Anki Manual*. [Online]. Available: https://docs.ankiweb.net/deck-options.html
`[Cần kiểm tra: ngày truy cập]`

[2] J. Ye, J. Su, and Y. Cao, "A stochastic shortest path algorithm for optimizing spaced repetition scheduling,"
in *Proc. 28th ACM SIGKDD Conf. Knowledge Discovery and Data Mining*, 2022, pp. 4381–4390, doi: 10.1145/3534678.3539081.

[3] Quizlet, trang tính năng AI chính thức trên quizlet.com. `[Cần kiểm tra: chọn trang chính thức cụ thể và ngày truy cập]`

[4] RemNote, "Your AI tutor: Learn any PDF to mastery." [Online]. Available: https://www.remnote.com/feature/learn-any-pdf
`[Cần kiểm tra: ngày truy cập]`

[5] Google, "6 ways to use NotebookLM to master any subject," *The Keyword*, 2025. [Online]. Available:
https://blog.google/technology/google-labs/notebooklm-student-features/

[6] OpenAI, "Introducing study mode," Jul. 29, 2025. [Online]. Available: https://openai.com/index/chatgpt-study-mode/

[7] H. Bastani, O. Bastani, A. Sungu, H. Ge, Ö. Kabakcı, and R. Mariman, "Generative AI without guardrails can harm
learning: Evidence from high school mathematics," *Proceedings of the National Academy of Sciences*, vol. 122, no. 26,
Art. no. e2422633122, 2025, doi: 10.1073/pnas.2422633122.

[8] Khan Academy, "Khanmigo." [Online]. Available: https://www.khanmigo.ai `[Cần kiểm tra: ngày truy cập]`

[9] P. Oreopoulos and N. Low, "One click away: AI tutoring with Khanmigo in a two-year school experiment," National
Bureau of Economic Research, Cambridge, MA, USA, Working Paper 35620, Aug. 2026, doi: 10.3386/w35620.

[10] L. A. Henkel, "Point-and-shoot memories: The influence of taking photos on memory for a museum tour,"
*Psychological Science*, vol. 25, no. 2, pp. 396–402, 2014, doi: 10.1177/0956797613504438.

[11] J. S. Soares and B. C. Storm, "Forget in a flash: A further investigation of the photo-taking-impairment effect,"
*Journal of Applied Research in Memory and Cognition*, vol. 7, no. 1, pp. 154–160, 2018, doi: 10.1016/j.jarmac.2017.10.004.

[12] A. Barasch, K. Diehl, J. Silverman, and G. Zauberman, "Photographic memory: The effects of volitional photo taking
on memory for visual and auditory aspects of an experience," *Psychological Science*, vol. 28, no. 8, pp. 1056–1066,
2017, doi: 10.1177/0956797617694868.

[13] S. S. H. Wong and S. W. H. Lim, "Take notes, not photos: Mind-wandering mediates the impact of note-taking
strategies on video-recorded lecture learning performance," *Journal of Experimental Psychology: Applied*, vol. 29,
no. 1, pp. 124–135, 2023, doi: 10.1037/xap0000375.

[14] M. M. Trego, J. S. Soares, and A. S. Ditta, "Snap & write: Examining the effect of taking photos and notes on
memory for lecture content," *Behavioral Sciences*, vol. 15, no. 5, Art. no. 561, 2025, doi: 10.3390/bs15050561.

[15] H. Ebbinghaus, *Memory: A Contribution to Experimental Psychology*, H. A. Ruger and C. E. Bussenius, Trans. New York, NY, USA: Teachers College, Columbia University, 1913. (Bản gốc: *Über das Gedächtnis*, Leipzig: Duncker & Humblot, 1885.)

[16] J. M. J. Murre and J. Dros, "Replication and analysis of Ebbinghaus' forgetting curve," *PLOS ONE*, vol. 10, no. 7, Art. no. e0120644, 2015, doi: 10.1371/journal.pone.0120644.

[17] J. Dunlosky, K. A. Rawson, E. J. Marsh, M. J. Nathan, and D. T. Willingham, "Improving students' learning with
effective learning techniques: Promising directions from cognitive and educational psychology," *Psychological
Science in the Public Interest*, vol. 14, no. 1, pp. 4–58, 2013, doi: 10.1177/1529100612453266.

[18] H. L. Roediger III and J. D. Karpicke, "Test-enhanced learning: Taking memory tests improves long-term
retention," *Psychological Science*, vol. 17, no. 3, pp. 249–255, 2006, doi: 10.1111/j.1467-9280.2006.01693.x.

[19] N. J. Cepeda, H. Pashler, E. Vul, J. T. Wixted, and D. Rohrer, "Distributed practice in verbal recall tasks: A
review and quantitative synthesis," *Psychological Bulletin*, vol. 132, no. 3, pp. 354–380, 2006,
doi: 10.1037/0033-2909.132.3.354.

[20] N. J. Cepeda, E. Vul, D. Rohrer, J. T. Wixted, and H. Pashler, "Spacing effects in learning: A temporal ridgeline
of optimal retention," *Psychological Science*, vol. 19, no. 11, pp. 1095–1102, 2008,
doi: 10.1111/j.1467-9280.2008.02209.x.

[21] J. Dunlosky and K. A. Rawson, "Overconfidence produces underachievement: Inaccurate self evaluations undermine
students' learning and retention," *Learning and Instruction*, vol. 22, no. 4, pp. 271–280, 2012,
doi: 10.1016/j.learninstruc.2011.08.003.

[22] B. Butterfield and J. Metcalfe, "Errors committed with high confidence are hypercorrected," *Journal of
Experimental Psychology: Learning, Memory, and Cognition*, vol. 27, no. 6, pp. 1491–1494, 2001,
doi: 10.1037/0278-7393.27.6.1491.

[23] B. S. Bloom, "The 2 sigma problem: The search for methods of group instruction as effective as one-to-one
tutoring," *Educational Researcher*, vol. 13, no. 6, pp. 4–16, 1984, doi: 10.3102/0013189X013006004.

[24] K. VanLehn, "The relative effectiveness of human tutoring, intelligent tutoring systems, and other tutoring
systems," *Educational Psychologist*, vol. 46, no. 4, pp. 197–221, 2011, doi: 10.1080/00461520.2011.611369.

[25] M. T. H. Chi, N. de Leeuw, M.-H. Chiu, and C. LaVancher, "Eliciting self-explanations improves understanding,"
*Cognitive Science*, vol. 18, no. 3, pp. 439–477, 1994, doi: 10.1207/s15516709cog1803_3.

[26] L. E. Richland, N. Kornell, and L. S. Kao, "The pretesting effect: Do unsuccessful retrieval attempts enhance
learning?," *Journal of Experimental Psychology: Applied*, vol. 15, no. 3, pp. 243–257, 2009, doi: 10.1037/a0016496.

[27] Apple Inc., "Recognizing text in images," *Apple Developer Documentation*. [Online]. Available:
https://developer.apple.com/documentation/vision/recognizing-text-in-images `[Cần kiểm tra: đường dẫn và ngày truy cập]`

[28] R. Smith, "An overview of the Tesseract OCR engine," in *Proc. 9th Int. Conf. Document Analysis and Recognition
(ICDAR)*, vol. 2, 2007, pp. 629–633, doi: 10.1109/ICDAR.2007.4376991.

[29] Apple Inc., "Foundation Models," *Apple Developer Documentation*. [Online]. Available:
https://developer.apple.com/documentation/foundationmodels `[Cần kiểm tra: đường dẫn và ngày truy cập]`

[30] Model Context Protocol, "Specification." [Online]. Available: https://modelcontextprotocol.io/specification
`[Cần kiểm tra: phiên bản đặc tả tương ứng với @modelcontextprotocol/sdk 1.32]`

[31] T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, *Introduction to Algorithms*, 3rd ed. Cambridge, MA,
USA: MIT Press, 2009, sec. 22.3–22.4.

[32] S. Leitner, *So lernt man lernen*. Freiburg, Germany: Herder, 1972.

[33] P. A. Woźniak, "Optimization of learning," M.S. thesis, Univ. of Technology in Poznań, Poznań, Poland, 1990.
`[Cần kiểm tra: thông tin xuất bản]`

[34] M. Kleppmann, A. Wiggins, P. van Hardenberg, and M. McGranaghan, "Local-first software: You own your data, in
spite of the cloud," in *Proc. 2019 ACM SIGPLAN Int. Symp. New Ideas, New Paradigms, and Reflections on Programming
and Software (Onward!)*, 2019, pp. 154–178, doi: 10.1145/3359591.3359737.

[35] M. Dworkin, "Recommendation for block cipher modes of operation: Galois/Counter Mode (GCM) and GMAC," NIST,
Gaithersburg, MD, USA, Special Publication 800-38D, 2007, doi: 10.6028/NIST.SP.800-38D.

# PHỤ LỤC

## A. Biểu đồ thực thể liên kết đầy đủ

`[Chèn sơ đồ: ERD đầy đủ 17 bảng — archify/studysnap-database-erd.html]`

## B. Phiếu khảo sát sau trải nghiệm (Google Forms)

Tiêu đề phiếu: **Đánh giá trải nghiệm học: StudySnap và chatbot AI**. Thời gian điền khoảng 12 phút. Các câu Likert dùng
thang 1 = Hoàn toàn không đồng ý, 5 = Hoàn toàn đồng ý.

**Phần 1. Thông tin chung**

1. Mã người tham gia (ví dụ P01). *Trả lời ngắn, bắt buộc*
2. Bạn là sinh viên năm mấy? *Chọn một: Năm 1 / 2 / 3 / 4 / 5 trở lên*
3. Ngành học của bạn. *Trả lời ngắn*
4. Trước thử nghiệm, bạn dùng chatbot AI để học bao lâu một lần? *Chọn một: Chưa bao giờ / Vài lần một tháng / Vài lần
   một tuần / Hằng ngày*
5. Trong thử nghiệm, bạn dùng chatbot nào? *Hộp kiểm: ChatGPT / Claude / Gemini / Copilot / Khác*
6. Bạn dùng chatbot theo cách nào? *Hộp kiểm: Hỏi giải thích / Tải slide lên và hỏi / Nhờ ra câu hỏi ôn / Dùng chế độ học
   (Study mode, Learning mode, Guided learning) / Khác*
7. Bạn học cách nào trước? *Chọn một: StudySnap trước / Chatbot trước*

**Phần 2. So sánh hai cách học**

Mỗi nhận định dưới đây được hỏi hai lần, một lần cho StudySnap và một lần cho chatbot AI. Trên Google Forms, dùng dạng
**Lưới trắc nghiệm** với hàng là nhận định và cột là mức 1–5; tạo hai lưới giống hệt nhau cho hai cách học.

| Mã | Nhận định | Liên hệ |
|---|---|---|
| C1 | Bắt đầu học nhanh, ít thao tác chuẩn bị | Tính dễ dùng |
| C2 | Nội dung bám sát tài liệu môn học của tôi | Bám tài liệu |
| C3 | Tôi tin rằng nội dung được giảng là chính xác | Độ tin cậy |
| C4 | Tôi được kiểm tra xem mình đã hiểu thật hay chưa | Gợi nhớ chủ động |
| C5 | Tôi phải tự nghĩ ra câu trả lời trước khi được xem đáp án | Gợi nhớ chủ động |
| C6 | Tôi được nhắc quay lại ôn đúng lúc | Ôn giãn cách |
| C7 | Công cụ nhớ được chỗ tôi còn yếu từ lần học trước | Cá nhân hoá |
| C8 | Tôi hỏi được bất cứ điều gì mình thắc mắc | Độ linh hoạt |
| C9 | Tôi thấy rõ tiến độ học của mình | Theo dõi tiến độ |
| C10 | Tôi yên tâm về quyền riêng tư của tài liệu và dữ liệu học | Quyền riêng tư |
| C11 | Tôi muốn tiếp tục dùng cách này cho các môn khác | Ý định sử dụng |

**Phần 3. Sự tự tin của người học**

8. Sau khi học, bạn tự tin mình nắm được bao nhiêu phần nội dung **chương học với StudySnap**? *Thang 0–10*
9. Câu tương tự cho **chương học với chatbot AI**. *Thang 0–10*
10. Sau bài kiểm tra, bạn thấy kết quả của mình so với mức tự tin ban đầu thế nào? *Chọn một: Thấp hơn nhiều / Thấp hơn một
    chút / Đúng như dự đoán / Cao hơn*
11. Cách học nào khiến bạn nhận ra mình "tưởng đã hiểu nhưng thật ra chưa hiểu"? *Chọn một: StudySnap / Chatbot / Cả hai
    / Không cách nào*
12. Khi chatbot giải thích, bạn có kiểm tra lại với slide hoặc giáo trình không? *Chọn một: Không bao giờ / Thỉnh thoảng /
    Thường xuyên / Luôn luôn*
13. Mức chọn tự tin trước khi lật thẻ trong StudySnap có giúp bạn đánh giá bản thân chính xác hơn không? *Likert 1–5*

**Phần 4. Tính dễ dùng của StudySnap (thang SUS)**

Dùng nguyên 10 câu của thang SUS bản tiếng Việt, Likert 1–5:

14. Tôi nghĩ tôi sẽ muốn dùng ứng dụng này thường xuyên.
15. Tôi thấy ứng dụng phức tạp một cách không cần thiết.
16. Tôi thấy ứng dụng dễ dùng.
17. Tôi nghĩ tôi cần người hỗ trợ kỹ thuật để dùng được ứng dụng này.
18. Tôi thấy các chức năng của ứng dụng được kết hợp tốt với nhau.
19. Tôi thấy ứng dụng có quá nhiều điểm thiếu nhất quán.
20. Tôi nghĩ hầu hết mọi người sẽ học cách dùng ứng dụng này rất nhanh.
21. Tôi thấy ứng dụng rất rườm rà khi sử dụng.
22. Tôi cảm thấy rất tự tin khi dùng ứng dụng.
23. Tôi cần học nhiều thứ trước khi có thể dùng được ứng dụng này.

`[Cần kiểm tra: dùng một bản dịch SUS tiếng Việt đã công bố nếu có, và trích nguồn gốc: J. Brooke, "SUS: A 'quick and
dirty' usability scale," 1996]`

**Phần 5. Câu hỏi mở**

24. Điều bạn thích nhất ở StudySnap là gì?
25. Điều khiến bạn khó chịu hoặc muốn thay đổi nhất ở StudySnap là gì?
26. Điều chatbot AI làm tốt hơn StudySnap là gì?
27. Nếu được chọn một cách để ôn thi môn này, bạn chọn cách nào và vì sao?
28. Bạn có đồng ý tham gia phỏng vấn ngắn 15–20 phút có quay video không? *Chọn một: Có / Không*

## C. Kịch bản phỏng vấn sau khảo sát (có quay video)

**Hình thức.** Phỏng vấn bán cấu trúc, một người phỏng vấn và một người tham gia, 15–20 phút, trực tiếp hoặc qua Google
Meet. Người phỏng vấn mở sẵn câu trả lời Forms của người tham gia để hỏi sâu.

**Mở đầu (2 phút).**

> "Cảm ơn bạn đã tham gia. Buổi trò chuyện này khoảng 15–20 phút, mình muốn nghe trải nghiệm thật của bạn, không có câu
> trả lời đúng hay sai, và mình không phải người làm ra chatbot nào nên bạn cứ nói thẳng. Buổi này sẽ được quay video chỉ để
> mình chép lại lời, video không đưa vào báo cáo và bạn được ghi bằng mã P… Bạn đồng ý cho mình bắt đầu quay không?"

*Chỉ bấm quay sau khi người tham gia đồng ý. Đọc lại câu đồng ý khi đã quay để có bằng chứng.*

**Phần 1. Thói quen học (3 phút)**

1. Trước thử nghiệm này, sau một buổi học trên lớp bạn thường làm gì với ảnh đã chụp?
2. Bạn thường dùng chatbot AI để học vào lúc nào, cho việc gì?

**Phần 2. Trải nghiệm với từng cách học (6 phút)**

3. Kể lại một lần học bằng StudySnap mà bạn nhớ nhất. Lúc đó bạn làm gì, cảm thấy thế nào?
   - *Hỏi thêm:* Bước nào làm bạn khựng lại hoặc khó hiểu?
4. Kể lại một lần học bằng chatbot mà bạn nhớ nhất.
   - *Hỏi thêm:* Bạn có kiểm tra lại câu trả lời của chatbot không? Vì sao?
5. Trong phiếu, bạn chấm [tiêu chí có chênh lệch lớn nhất] cho StudySnap là [x] và cho chatbot là [y]. Bạn có thể giải
   thích vì sao không?
6. Gia sư AI trong StudySnap luôn hỏi trước rồi mới giảng, và không cho bạn hỏi tự do giữa buổi. Bạn thấy điều đó giúp
   ích hay gây khó chịu?

**Phần 3. Sự tự tin và độ chính xác (4 phút)**

7. Trước bài kiểm tra, bạn nghĩ mình sẽ làm được bao nhiêu? Kết quả thực tế làm bạn bất ngờ không?
8. Có lúc nào bạn cảm thấy đã hiểu bài sau khi đọc lời giải thích của chatbot, nhưng đến lúc kiểm tra thì không làm được?
   Kể cụ thể.
9. Việc chọn mức tự tin trước khi lật thẻ thay đổi cách bạn ôn như thế nào, nếu có?

**Phần 4. Điểm mạnh, điểm yếu và ý định dùng tiếp (3 phút)**

10. Nếu phải nói với một người bạn về StudySnap trong một câu, bạn sẽ nói gì?
11. Bạn sẽ dùng StudySnap và chatbot cùng nhau như thế nào, nếu có?
12. Điều gì sẽ khiến bạn bỏ dùng StudySnap?

**Kết thúc (1 phút).**

> "Còn điều gì bạn muốn nói mà mình chưa hỏi không? Cảm ơn bạn rất nhiều."

*Dừng quay. Ghi chú ngay 3 ý chính và cảm nhận của người phỏng vấn trong vòng 10 phút sau buổi.*

**Lưu ý cho người phỏng vấn.** Hỏi bằng câu mở, không gợi ý câu trả lời ("Bạn thấy gia sư hay đúng không?" là câu dẫn
dắt, nên tránh). Khi người tham gia trả lời chung chung, hỏi "Bạn có thể kể một lần cụ thể không?". Không bảo vệ sản phẩm
khi người tham gia chê.


## D. Danh sách đường dẫn API

`[Trích 74 đường dẫn từ contracts/openapi.yaml, dạng bảng: phương thức, đường dẫn, mô tả]`

## E. Ma trận yêu cầu chức năng

`[Trích FR-01…FR-23 và trạng thái từ docs/architecture.md]`
