# Bước 3 (phần 1): Chương 1, các mục còn lại

Ghép với `thesis-ch1-co-so-ly-thuyet.md` (mục 1.3) để thành Chương 1 hoàn chỉnh. Trích dẫn `[n]` tiếp nối danh mục
[1]–[17] của mục 1.3; các nguồn mới [18]–[24] liệt kê ở cuối file.

Đánh dấu giữ quy ước cũ: `[Cần số liệu: ...]` là chỗ bạn điền sau khảo sát, `[Cần kiểm tra: ...]` là thông tin cần
bạn dùng thử ứng dụng để xác nhận, `[Chèn ảnh: ...]` là ảnh bạn tự chụp.

---

## 1.1 Đặt vấn đề (giữ bản Word, chỉ sửa đoạn cuối)

Mẫu HUST yêu cầu mục này chỉ nêu vấn đề, không nêu giải pháp. Ba đoạn "khoảng trống" của bạn giữ nguyên. Đoạn cuối
hiện đang giới thiệu Studysnap và các tính năng (heatmap, chia sẻ ảnh); mình đề xuất thay bằng đoạn sau, phần giải
pháp chuyển sang 1.5:

> Ba khoảng trống trên cho thấy vấn đề không nằm ở việc thiếu công cụ ghi lại, mà ở việc nội dung đã ghi lại không
> được đưa vào một quy trình ôn tập có chủ đích. Nếu khoảng cách giữa "chụp trên lớp" và "ôn ở nhà" được rút ngắn,
> người học có thể tận dụng chính tư liệu mình đã có để ôn tập thường xuyên hơn, thay vì dồn việc ôn vào những ngày
> sát kỳ thi. Phần tiếp theo trình bày kết quả khảo sát người học và các ứng dụng hiện có để làm rõ khoảng trống này.

Lưu ý về Hình 1.1: xin phép bạn sinh viên trong ảnh, hoặc bỏ họ tên và mã số khỏi chú thích.

---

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
FSRS bên cạnh thuật toán SM-2 [18], [19]. Anki chạy được khi không có mạng và lập lịch tốt, nhưng người học phải tự
tạo thẻ và giao diện khó tiếp cận với người mới.

**Quizlet** cung cấp thẻ ghi nhớ và các chế độ học như Learn và Test, cùng công cụ AI tạo thẻ và đề kiểm tra từ ghi
chú [20]. Quizlet dễ dùng và có kho học liệu lớn, nhưng dữ liệu nằm trên đám mây, nhiều tính năng AI thuộc gói trả phí,
và thẻ không gắn với slide hay ảnh của từng buổi học. `[Cần kiểm tra: tên gọi hiện tại của các tính năng AI trên
quizlet.com; trợ lý Q-Chat được nguồn thứ cấp cho là đã ngừng từ 2025 nhưng chưa thấy thông báo chính thức, nên
không nhắc tới Q-Chat nếu không xác nhận được.]`

**RemNote** kết hợp ghi chú và thẻ ghi nhớ. Ứng dụng có gia sư AI đi qua từng phần của tệp PDF, tự sinh thẻ và câu
hỏi, trả lời có trích dẫn trang, và có lịch ôn theo ngày thi [21]. Đây là sản phẩm gần nhất với hướng của đề tài; khác
biệt nằm ở chỗ RemNote là dịch vụ đám mây, không có luồng chụp bảng trên lớp rồi gắn vào đúng slide, và gia sư hoạt
động theo kiểu hỏi đáp.

**Google NotebookLM** là trợ lý AI trên tài liệu do người dùng tải lên. Từ tháng 9/2025, NotebookLM sinh được thẻ ghi
nhớ và câu hỏi trắc nghiệm từ nguồn, kèm giải thích có trích dẫn [22]. NotebookLM bám nguồn tốt nhưng chưa có lịch ôn
giãn cách. `[Cần kiểm tra: đến 30/11/2026, tính năng ôn giãn cách cho thẻ của NotebookLM mới ở mức thử nghiệm, chưa
được Google công bố; kiểm tra lại trước khi nộp.]`

**Chế độ học của chatbot đa năng.** ChatGPT Study Mode, ra mắt ngày 29/07/2025, dẫn dắt người học từng bước thay vì
đưa đáp án ngay; chế độ này được xây dựng bằng chỉ dẫn hệ thống và người học có thể tắt bất cứ lúc nào [23]. Cách
tiếp cận này linh hoạt, nhưng phương pháp dạy nằm hoàn toàn trong lời nhắc, không có lộ trình, không có bước kiểm
tra bắt buộc và không kết nối với hoạt động ôn tập. Nghiên cứu của Bastani và cộng sự [16] cho thấy rủi ro của việc
dùng AI không có rào chắn trong học tập.

**Khanmigo** của Khan Academy là gia sư AI theo phương pháp Socrates, gắn với bài tập trên nền tảng [24]. Thử nghiệm
hai năm của Oreopoulos và Low [17] cho thấy học sinh hầu như đều được dùng Khanmigo nhưng hiếm khi trao đổi thực chất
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

---

## 1.4 Mục tiêu và phạm vi đề tài (viết lại từ bản Word)

Bản Word đang mô tả phạm vi cũ (ứng dụng đa nền tảng iOS và Android, heatmap, chia sẻ ảnh, AI để giai đoạn sau). Bản
dưới đây khớp với sản phẩm hiện tại.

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

---

## 1.5 Định hướng giải pháp (viết lại từ bản Word)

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

---

## 1.6 Bố cục đồ án

Phần còn lại của báo cáo được tổ chức như sau.

Chương 2 phân tích yêu cầu của hệ thống. Chương này xác định các tác nhân, trình bày biểu đồ use case tổng quát và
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

---

## Tài liệu tham khảo bổ sung cho Chương 1 (tiếp nối [1]–[17])

[18] Anki, "Deck options: FSRS," *Anki Manual*. [Online]. Available: https://docs.ankiweb.net/deck-options.html
`[Cần kiểm tra: ngày truy cập]`

[19] J. Ye, J. Su, and Y. Cao, "A stochastic shortest path algorithm for optimizing spaced repetition scheduling,"
in *Proc. 28th ACM SIGKDD Conf. Knowledge Discovery and Data Mining*, 2022, pp. 4381–4390, doi: 10.1145/3534678.3539081.

[20] Quizlet, trang tính năng AI chính thức trên quizlet.com. `[Cần kiểm tra: chọn trang chính thức cụ thể và ngày truy cập]`

[21] RemNote, "Your AI tutor: Learn any PDF to mastery." [Online]. Available: https://www.remnote.com/feature/learn-any-pdf
`[Cần kiểm tra: ngày truy cập]`

[22] Google, "6 ways to use NotebookLM to master any subject," *The Keyword*, 2025. [Online]. Available:
https://blog.google/technology/google-labs/notebooklm-student-features/

[23] OpenAI, "Introducing study mode," Jul. 29, 2025. [Online]. Available: https://openai.com/index/chatgpt-study-mode/

[24] Khan Academy, "Khanmigo." [Online]. Available: https://www.khanmigo.ai `[Cần kiểm tra: ngày truy cập]`
