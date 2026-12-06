# StudySnap — bản thảo báo cáo đồ án tốt nghiệp (Chương 2–5)

Bản thảo này viết theo "Hướng dẫn viết đồ án tốt nghiệp: Xây dựng ứng dụng di động cho giáo dục" (mục b–e:
khảo sát và phân tích yêu cầu, công nghệ, thiết kế, thực nghiệm). Viết ngày 06/12/2026 từ nhánh `demo`
(`8afaad4`), dựa trên `docs/product-brief.md`, `docs/architecture.md`, `docs/status.md` và mã nguồn.

**Quy ước đánh dấu.** Mọi chỗ nằm trong ngoặc vuông `[...]` là việc chưa làm được từ mã nguồn hay Internet và
cần người viết hoặc một agent khác xử lý tiếp:

- `[Chèn ảnh: ...]` — ảnh chụp màn hình sản phẩm thật (chỉ dùng ở Chương 5).
- `[Chèn wireframe: ...]` — wireframe/mockup (Figma hoặc vẽ tay) cho Chương 4; **không** dùng ảnh chụp app.
- `[Chèn sơ đồ: ...]` — sơ đồ UML/kiến trúc; nguồn gợi ý ghi kèm (sơ đồ Archify ở `archify/` của checkout chính,
  hoặc Mermaid trong `docs/product-brief.md`).
- `[Cần số liệu: ...]` — số liệu khảo sát/đo chưa có; **không được tự điền số**.
- `[Cần kiểm tra: ...]` — thông tin lấy từ Internet hoặc trí nhớ cần đối chiếu lại nguồn gốc trước khi nộp.
- `[Chủ dự án xác nhận: ...]` — lựa chọn thiết kế cần chủ dự án khẳng định đó là chủ ý.

Trích dẫn dạng `[n]` trỏ tới danh mục tài liệu tham khảo ở cuối. Định dạng trích dẫn chính thức theo văn bản
chung của trường `[Cần kiểm tra: chuyển sang chuẩn trích dẫn của trường, IEEE hay APA]`.

Nguyên tắc trung thực (giữ khi chỉnh sửa): phân biệt ba mức *có code và test*, *đã chạy thật* (Docker, HTTP,
Simulator, CLI thật) và *chưa kiểm chứng* (iPhone thật, người dùng thật, số đo hiệu quả học tập). StudySnap
**chưa** có người dùng thật và chưa có số đo hiệu quả học tập.

---

## Chương 2. Khảo sát và phân tích yêu cầu

### 2.1 Khảo sát người dùng và bối cảnh thực tế

**Đối tượng.** Sinh viên đại học học các môn có slide bài giảng (PDF/PPTX) và có ghi bảng trên lớp; ngoài ra
là người tự học theo chủ đề (môn "Gia sư tự do"). Ứng dụng không nhắm tới học sinh phổ thông hay giáo viên.

**Phương pháp khảo sát.** `[Cần số liệu: chưa thực hiện khảo sát. Đề xuất: phiếu khảo sát trực tuyến 15–20 câu
gửi sinh viên [trường/khoa], mục tiêu ≥ 30 người; phỏng vấn ngắn 5–8 sinh viên (10–15 phút); ghi rõ số người
tham gia, thời gian (từ ngày … đến ngày …), hình thức (Google Forms / trực tiếp).]`

Các câu hỏi khảo sát đề xuất, mỗi câu kiểm một giả thuyết cụ thể mà sản phẩm dựa vào:

| Giả thuyết (khó khăn cụ thể) | Câu hỏi khảo sát gợi ý | Kết quả |
|---|---|---|
| H1. Sinh viên chụp slide/bảng bằng điện thoại nhưng hiếm khi xem lại ảnh trước kỳ thi. | "Trong một tuần, bạn chụp bao nhiêu ảnh bảng/slide?"; "Bạn xem lại bao nhiêu phần trong số đó trước khi thi?" | `[Cần số liệu]` |
| H2. Ảnh chụp nằm lẫn trong thư viện ảnh, không gắn với môn/bài nên khó tìm lại. | "Khi cần tìm lại ảnh bảng của một buổi học, bạn mất bao lâu?" | `[Cần số liệu]` |
| H3. Sinh viên ôn chủ yếu bằng đọc lại và ôn dồn vài ngày trước thi, ít dùng tự kiểm tra hay ôn giãn cách. | "Bạn thường ôn bằng cách nào?" (đọc lại / tóm tắt / tự hỏi–đáp / flashcard / làm đề); "Bạn bắt đầu ôn trước thi bao nhiêu ngày?" | `[Cần số liệu]` |
| H4. Làm flashcard thủ công tốn thời gian nên ít người duy trì. | "Bạn đã từng dùng Anki/Quizlet chưa? Vì sao bỏ?" | `[Cần số liệu]` |
| H5. Sinh viên đã dùng chatbot AI để học nhưng chatbot không biết mình hổng chỗ nào và không nhớ buổi trước. | "Bạn dùng ChatGPT/Gemini/Claude để học thế nào? Điều gì làm bạn không hài lòng?" | `[Cần số liệu]` |
| H6. Sinh viên lo ngại đưa ảnh vở, tài liệu môn học lên dịch vụ AI đám mây, hoặc ngại trả phí. | "Bạn có ngại tải tài liệu học tập lên dịch vụ AI không? Bạn sẵn sàng trả bao nhiêu mỗi tháng?" | `[Cần số liệu]` |

Khi chưa có số liệu, chương này chỉ được trình bày H1–H6 như **giả thuyết thiết kế**, không phải kết luận.
Lập luận có trích dẫn hỗ trợ cho H3: tổng quan của Dunlosky và cộng sự [3] xếp *đọc lại* và *tô đậm* vào nhóm
kỹ thuật hữu ích thấp, còn *tự kiểm tra* (practice testing) và *ôn giãn cách* (distributed practice) vào nhóm
hữu ích cao. Đây là kết quả trên người học nói chung, không phải số liệu về sinh viên Việt Nam.

**Quan sát bối cảnh.** `[Cần số liệu: mô tả một buổi học thực tế đã quan sát (môn, số sinh viên chụp bảng,
thời điểm chụp), nếu có. Nếu không quan sát được thì bỏ đoạn này.]`

**Persona minh hoạ** (không phải dữ liệu thật, ghi rõ trong báo cáo): *Lan*, sinh viên năm 2, học *Giải tích 3*
(có slide, thi ngày 20/12) và *Tiếng Anh chuyên ngành* (chủ yếu ghi vở). Lan chụp 3–5 ảnh bảng mỗi buổi, ôn
dồn tuần trước thi, đã thử Anki nhưng bỏ vì làm thẻ mất thời gian.

### 2.2 Khảo sát các ứng dụng có sẵn

Chỉ khảo sát các ứng dụng có cùng mục tiêu: **biến tài liệu học tập thành ôn tập có hệ thống và/hoặc học với
AI bám tài liệu**. Không đưa các nền tảng khoá học video (Coursera, Udemy…) vào so sánh.

Các ứng dụng được chọn:

1. **Anki** — flashcard mã nguồn mở, ôn giãn cách. Từ bản 23.10 có bộ lập lịch FSRS (Free Spaced Repetition
   Scheduler) tích hợp sẵn bên cạnh SM-2 cũ [10][11]. Người học tự làm thẻ; không có AI sinh thẻ trong bản gốc.
2. **Quizlet** — flashcard và các chế độ học (Learn, Test); tính năng AI tạo thẻ/bài kiểm tra từ ghi chú
   ("Magic Notes", sau đổi tên thành Study Guides) và gia sư chat Q-Chat [12][13].
   `[Cần kiểm tra: tình trạng Q-Chat và tên gọi tính năng hiện tại trên quizlet.com]`
3. **RemNote** — ghi chú kết hợp flashcard; tạo thẻ và quiz từ PDF bằng AI, ôn giãn cách (có FSRS), lập lịch
   theo ngày thi, gia sư AI hỏi đáp trên tài liệu [14].
4. **Google NotebookLM** — trợ lý AI trên tài liệu người dùng tải lên; từ 09/2025 có flashcard và quiz sinh từ
   nguồn, giải thích kèm trích dẫn, chế độ "Learning Guide" hỏi gợi mở thay vì trả lời ngay [15].
5. **ChatGPT Study Mode / Claude Learning Mode** — chế độ học của chatbot đa năng: dẫn dắt từng bước theo kiểu
   Socrates thay vì đưa đáp án; ChatGPT Study Mode ra mắt 29/07/2025, chạy bằng chỉ dẫn hệ thống tuỳ chỉnh và
   người học có thể tắt để lấy đáp án ngay [16].
6. **Khanmigo** (Khan Academy) — gia sư AI theo kiểu Socrates gắn với bài tập của Khan Academy. Đánh giá độc lập
   ghi nhận gia sư vẫn có thể bị "dụ" đưa đáp án và học sinh ít chủ động dùng [17][18]. Đưa vào như tham chiếu
   về gia sư AI, dù đối tượng chính là học sinh phổ thông và nội dung không phải tài liệu của người học.

`[Chèn ảnh: ảnh chụp màn hình từng ứng dụng, tự cài và dùng thử để không cần trích dẫn; nếu lấy ảnh trên mạng
thì lấy từ trang chính thức của nhà phát triển (apps.ankiweb.net, quizlet.com, remnote.com,
notebooklm.google, openai.com, khanmigo.ai), không lấy từ App Store/Google Play.]`

**Bảng so sánh tính năng chính** (theo tính năng công khai tại thời điểm khảo sát;
`[Cần kiểm tra: dùng thử lại từng ứng dụng, ghi ngày dùng thử và phiên bản]`):

| Tính năng | Anki | Quizlet | RemNote | NotebookLM | Chat AI (chế độ học) | **StudySnap** |
|---|---|---|---|---|---|---|
| Thẻ ôn + lịch giãn cách | Có (SM-2, FSRS) | Có (chế độ Learn) `[Cần kiểm tra: có lập lịch giãn cách thật hay không]` | Có (FSRS) | Thẻ, không lập lịch giãn cách `[Cần kiểm tra]` | Không | Có (bậc 1/3/7/14 ngày, nhân đôi tới 365) |
| AI sinh thẻ từ tài liệu | Không (cần add-on) | Có | Có | Có | Theo yêu cầu, không lưu thành bộ thẻ | Có, **thẻ là nháp, có trích đoạn nguồn được máy chủ kiểm** |
| Đầu vào là ảnh chụp bảng/vở trên lớp | Không | `[Cần kiểm tra]` | `[Cần kiểm tra]` | Ảnh làm nguồn `[Cần kiểm tra]` | Có (đa phương thức) | Có, **OCR trên iPhone, ảnh gắn vào đúng slide do người học xác nhận** |
| Tổ chức theo môn → tuần/chương → slide | Theo bộ thẻ | Theo bộ thẻ/lớp | Theo cây ghi chú | Theo notebook | Không | Có |
| Gia sư AI dẫn buổi học | Không | Q-Chat `[Cần kiểm tra]` | Có (hỏi đáp) | Learning Guide | Có (Socratic, chỉ dẫn hệ thống) | Có, **pha thăm dò → lộ trình DAG → dạy → kiểm tra do máy chủ cưỡng chế** |
| Trí nhớ người học giữa các buổi gắn với kết quả ôn | Không | `[Cần kiểm tra]` | `[Cần kiểm tra]` | Không | Bộ nhớ chung, không gắn số liệu ôn | Có, theo môn (5 buổi gần nhất + kết quả ôn 30 ngày) |
| Ôn khi không có mạng | Có | Có (bản trả phí) `[Cần kiểm tra]` | Có `[Cần kiểm tra]` | Không | Không | Có (SQLite + outbox) |
| Dữ liệu nằm ở đâu | Máy người dùng + AnkiWeb | Đám mây Quizlet | Đám mây RemNote | Đám mây Google | Đám mây nhà cung cấp | **Máy chủ tự host** của người học/nhóm; ảnh gốc ở iPhone |
| Chi phí | Miễn phí (trừ bản iOS) `[Cần kiểm tra giá]` | Miễn phí + Plus `[Cần kiểm tra giá]` | Miễn phí + trả phí cho AI | Miễn phí + gói trả phí | Miễn phí + gói trả phí | Miễn phí mã nguồn; chi phí AI tuỳ lựa chọn (0 đồng với AI trên iPhone) |
| Nền tảng | Desktop, Android, iOS, web | Web, Android, iOS | Desktop, web, Android, iOS | Web, Android, iOS | Web, di động | **Chỉ iPhone** (iOS 16.4+) + máy chủ Docker |

**Nhận xét ưu và nhược điểm**

- **Anki** mạnh nhất về lập lịch (FSRS được tối ưu theo dữ liệu ôn của từng người [11]) và chạy offline, nhưng
  người học phải tự làm thẻ, giao diện khó với người mới; ma sát tạo thẻ chính là lý do H4.
- **Quizlet** dễ dùng, kho thẻ lớn, có AI; nhưng dữ liệu nằm trên đám mây, nhiều tính năng AI thuộc gói trả phí,
  và không gắn thẻ với slide hay ảnh của từng buổi học.
- **RemNote** gần StudySnap nhất về "PDF → thẻ → ôn giãn cách + gia sư AI", lập lịch theo ngày thi. Khác biệt:
  RemNote là dịch vụ đám mây, không có luồng "chụp bảng trên lớp → khớp đúng slide", và gia sư là hỏi đáp tự do.
- **NotebookLM** bám nguồn tốt, có trích dẫn; nhưng không có lịch ôn giãn cách và (theo một đánh giá) thẻ sinh
  ra không sửa được `[Cần kiểm tra]`.
- **Chế độ học của chat AI** linh hoạt, hỏi gì cũng được; nhưng cách dạy nằm hoàn toàn trong prompt, người học
  tắt được bất cứ lúc nào [16], không có lộ trình, không có kiểm tra bắt buộc và không khép vòng với ôn tập.
  Bastani và cộng sự [19] cho thấy học sinh dùng GPT-4 không có rào chắn làm bài luyện tập tốt hơn nhưng làm bài
  kiểm tra sau đó kém hơn nhóm không dùng; phiên bản có rào chắn kiểu gia sư giảm được tác hại này.
  `[Cần kiểm tra: số liệu chính xác trong [19] trước khi trích]`
- **Khanmigo** cho thấy hai bài học thiết kế: chỉ dặn model "không đưa đáp án" thì chưa đủ [17], và người học
  phải *chủ động* mở gia sư thì ít dùng [18].

**StudySnap khác biệt ở đâu.** (1) Đầu vào là *ảnh chụp trên lớp + slide của môn*, ảnh được khớp vào đúng slide
nhưng **người học luôn là người xác nhận**; (2) AI là lõi nhưng **mọi thẻ AI là nháp có trích đoạn nguồn được
máy chủ đối chiếu**; (3) gia sư có **khung sư phạm do máy chủ cưỡng chế** (thứ tự pha, lộ trình DAG, nguồn có
thật, không cho kết thúc khi còn bước chưa kiểm tra), không chỉ dựa vào prompt như chế độ học của chat AI;
(4) **vòng khép kín** gia sư → thẻ cho điểm yếu → ôn giãn cách → kết quả ôn quay lại gia sư; (5) **riêng tư và
tự host**: ảnh không rời iPhone theo mặc định, có lựa chọn AI 0 đồng trên máy.

**Thị trường và mô hình kinh doanh.** Đề tài không định hướng thương mại hoá (mã nguồn tự host, phục vụ cá nhân
hoặc nhóm học), nên bỏ phần này. `[Chủ dự án xác nhận: bỏ phần thị trường/mô hình kinh doanh]`

### 2.3 Mục tiêu giáo dục và định hướng sử dụng

**Mục tiêu đo được cho người học** (đề xuất; mỗi mục tiêu có chỉ số mà app đã ghi lại được):

1. Sau mỗi buổi học trên lớp, người học có thẻ ôn đã duyệt cho nội dung chính của buổi đó trong vòng 24 giờ
   (chỉ số: thời gian từ lúc chụp tới lúc có thẻ `ACCEPTED`).
2. Duy trì ôn tập phân tán: ôn ít nhất 5 ngày/tuần, mỗi lần 5–10 phút (chỉ số: lịch tháng, chuỗi ngày học).
3. Đạt tỉ lệ nhớ (Nhớ / tổng lượt ôn) ≥ 80% trên thẻ đến hạn sau 4 tuần sử dụng (chỉ số: "Tỉ lệ nhớ 8 tuần").
4. Trước ngày thi, ≥ 80% thẻ của môn ở mức "vững" (nhớ ≥ 2 lần liền, khoảng ôn ≥ 7 ngày) (chỉ số: "Sẵn sàng thi").
5. Với chương khó, mức hiểu do gia sư đánh giá tăng ít nhất 1 bậc (thang 1–5) qua 2–3 buổi (chỉ số: tóm tắt gia
   sư "2/5 → 4/5").
6. Tự đánh giá sát thực tế hơn theo thời gian (chỉ số: "Tự đánh giá đúng" — mức chắc chắn khớp kết quả).

`[Chủ dự án xác nhận: các ngưỡng 80%, 5 ngày/tuần là mục tiêu đề xuất, chưa có số đo]`

**Đối tượng sử dụng.** Sinh viên đại học (từ 18 tuổi), mọi ngành có slide bài giảng; người tự học muốn có gia sư
theo chủ đề. Không thiết kế cho trẻ em; không thu dữ liệu của người chưa đủ tuổi.

**Bối cảnh triển khai.** (a) *Trên lớp*: chụp bảng/vở gắn với môn và tuần/chương; (b) *ngoài giờ, tự học*: duyệt
thẻ, ôn 5–10 phút mỗi ngày (kể cả khi không có mạng), học với gia sư cho chương khó; (c) *nhóm học*: một sinh viên
tự host máy chủ, mời bạn cùng nhóm dùng chung và chia sẻ môn (chỉ đọc). Không có phân hệ giáo viên.

### 2.4 Cơ sở lý thuyết

Các lựa chọn thiết kế chính của StudySnap dựa trên các kết quả nghiên cứu sau (mỗi mục nói rõ áp dụng vào đâu).

**Hiệu ứng ôn giãn cách (spacing effect).** Ebbinghaus [1] mô tả đường cong quên; tổng hợp của Cepeda và cộng sự
[2] trên hàng trăm thí nghiệm xác nhận ôn phân tán cho trí nhớ dài hạn tốt hơn ôn dồn. *Áp dụng*: lịch ôn theo
bậc 1/3/7/14 ngày rồi nhân đôi; phiên ôn ngắn tối đa 10 thẻ.

**Hiệu ứng kiểm tra / gợi nhớ chủ động (testing effect, retrieval practice).** Roediger và Karpicke [4] cho thấy
tự kiểm tra cho kết quả nhớ sau một tuần tốt hơn đọc lại, dù người học *cảm thấy* đọc lại hiệu quả hơn. *Áp dụng*:
thẻ dạng hỏi–đáp, người học phải tự nhớ trước khi lật (chờ tối thiểu 3 giây); gia sư đặt câu `check` sau mỗi bước
và ẩn đáp án khỏi app.

**Siêu nhận thức và hiệu chỉnh độ tự tin (metacognition, calibration).** Người học thường đánh giá quá cao mức
hiểu của mình [3]. Lỗi sai khi rất tự tin, nếu được phản hồi, lại được sửa tốt hơn lỗi sai khi không chắc
(hypercorrection effect) [7]. *Áp dụng*: chọn mức chắc chắn 1–5 trước khi lật thẻ; thẻ "Quên" khi đã tự tin
(≥ 4) quay lại sau 12 giờ thay vì 1 ngày; chỉ số "Tự đánh giá đúng"; gia sư nhận mức tự tin 4 nấc kèm mỗi câu trả lời.

**Tự giải thích (self-explanation).** Chi và cộng sự [6] cho thấy yêu cầu người học tự giải thích khi học giúp
hiểu sâu hơn. *Áp dụng*: mỗi câu trả lời cho gia sư có ô "tự giải thích", gia sư dùng nó để chẩn đoán hiểu nhầm.

**Kiểm tra trước khi học (pretesting) và đoán trước.** Trả lời thử trước khi được dạy, kể cả trả lời sai, giúp
học phần sau tốt hơn [8]. *Áp dụng*: câu `predict` trước mỗi lời giảng; pha thăm dò (PROBE) đầu buổi.

**Gia sư cá nhân và hệ thống gia sư thông minh (ITS).** Bloom [5] báo cáo học 1-1 với gia sư vượt trội lớp học
thông thường ("bài toán 2 sigma"); VanLehn [9] tổng hợp rằng ITS theo từng bước đạt hiệu quả gần với gia sư người.
Cấu trúc kinh điển của ITS gồm mô hình người học, mô hình miền và mô hình sư phạm. *Áp dụng*: hồ sơ người học theo
môn (mô hình người học), tài liệu của tuần/chương và lộ trình DAG (mô hình miền), pha và luật của máy chủ (mô hình
sư phạm). `[Cần kiểm tra: con số 2 sigma đã bị các nghiên cứu sau đánh giá lại; nên trích VanLehn [9] khi nói về
hiệu quả thực tế]`

**Học thành thạo (mastery learning).** Không đi tiếp khi nền chưa vững [5]. *Áp dụng*: gia sư giảng lại theo cách
khác khi sai; máy chủ không cho kết thúc buổi khi còn bước chưa được kiểm tra.

**Quyền riêng tư theo thiết kế và phần mềm local-first.** Bảo vệ dữ liệu là mặc định của kiến trúc, không phải
tuỳ chọn [20]; dữ liệu chính nằm trên thiết bị và máy của người dùng, đồng bộ khi có mạng [21]. *Áp dụng*: OCR trên
iPhone, lịch ôn tính trên máy, outbox đồng bộ sau, máy chủ tự host.

Ứng dụng **không** dùng gamification theo nghĩa điểm thưởng, huy hiệu hay bảng xếp hạng; chỉ có chuỗi ngày học và
danh sách "Bắt đầu" (mục 4.6), nên không trình bày lý thuyết gamification.

### 2.5 Tác nhân

| Tác nhân | Mô tả | Kênh |
|---|---|---|
| Người học | Sinh viên dùng app hằng ngày; tạo môn, tải tài liệu, chụp bài, duyệt thẻ, ôn, học với gia sư, xem hiệu suất | App iPhone |
| Thành viên được mời | Người học dùng chung máy chủ của người khác; xem môn được chia sẻ (chỉ đọc); dùng gia sư nếu chủ máy chủ mở | App iPhone |
| Chủ máy chủ (quản trị) | Người tự host; đăng nhập CLI gia sư, mở quyền cho thành viên, theo dõi người dùng, chi phí, nhật ký, dữ liệu | Máy chủ + web `/admin` |
| Hệ thống AI ngoài (tác nhân phụ) | Provider LLM (khoá API), Claude CLI/Codex CLI, Apple Intelligence | API/tiến trình |

### 2.6 Biểu đồ use case

`[Chèn sơ đồ: biểu đồ use case tổng quát (UML) với 3 tác nhân chính ở trên. Có thể vẽ bằng draw.io/PlantUML
theo danh sách dưới đây.]`

Use case tổng quát:

- Người học: Thiết lập lần đầu · Quản lý môn học · Tải tài liệu · Chụp bài và xác nhận slide · Duyệt thẻ ôn ·
  Tự viết thẻ · Ôn tập · Học với gia sư · Xem Hôm nay · Xem hiệu suất học · Chọn cách AI làm việc · Quản lý tài khoản.
- Thành viên được mời: các use case của người học + Xem môn được chia sẻ.
- Chủ máy chủ: Đăng nhập CLI gia sư · Đặt runtime mặc định · Cấp quyền thành viên · Theo dõi người dùng và chi phí
  · Xem phiên gia sư · Xem nhật ký · Sửa/xoá dữ liệu.

`[Chèn sơ đồ: biểu đồ use case phân rã cho (1) "Chụp bài và xác nhận slide", (2) "Ôn tập", (3) "Học với gia sư",
(4) "Quản lý môn học".]`

### 2.7 Đặc tả use case quan trọng

**UC-04 — Chụp bài và xác nhận slide**

| Mục | Nội dung |
|---|---|
| Tác nhân | Người học |
| Tiền điều kiện | Đã đăng nhập; có ít nhất một môn; (môn Đầy đủ) tuần/chương có tài liệu `READY` |
| Luồng chính | 1. Người học mở tab Chụp; camera gắn sẵn môn + tuần/chương hiện tại. 2. Chụp ảnh, ghi chú một dòng (tuỳ chọn). 3. App đọc chữ bằng Apple Vision trên máy. 4. App gửi chữ OCR (không gửi ảnh) lên máy chủ. 5. Máy chủ so chữ với chữ slide (không phân biệt dấu), trả 1 gợi ý + 3 lựa chọn kèm mức `HIGH/MEDIUM/LOW`. 6. Người học chọn một slide hoặc "Không gắn". 7. Máy chủ sinh 1–3 thẻ nháp có trích đoạn nguồn. |
| Luồng thay thế | 3a. Người học đã chọn OCR máy chủ: ảnh gửi tới máy chủ, Claude (haiku) đọc trong một lượt, ảnh không được lưu. 5a. Điểm trong tuần thấp: tìm trong cả môn, gợi ý ghi "Ở Chương N". 6a. Mất mạng: xác nhận vào outbox, gửi khi có mạng. 7a. Người học chọn soạn thẻ trên iPhone: Apple Intelligence sinh thẻ trên máy rồi gửi nháp lên. |
| Ngoại lệ | OCR không đọc được chữ: vẫn lưu ảnh, không gợi ý slide. Tài liệu chưa `READY`: ảnh ở trạng thái chờ khớp. |
| Hậu điều kiện | Ảnh gắn với một slide hoặc `NONE`; thẻ nháp xuất hiện ở tab Thẻ ôn |
| Quy tắc | Không bao giờ tự gắn slide (D-10). Ảnh gốc chỉ ở iPhone theo mặc định (D-09). |

**UC-05 — Ôn tập**

| Mục | Nội dung |
|---|---|
| Tác nhân | Người học |
| Tiền điều kiện | Có thẻ `ACCEPTED` đến hạn (hoặc chọn "Ôn trước hạn") |
| Luồng chính | 1. Mở tab Ôn tập (hoặc từ thông báo/“Việc tiếp theo”). 2. Lọc theo môn (tuỳ chọn). 3. Với mỗi thẻ (tối đa 10/phiên): đọc câu hỏi → chọn mức chắc chắn 1–5 → chờ tối thiểu 3 giây → lật → tự chấm Nhớ / Mơ hồ / Quên → (tuỳ chọn) xem slide nguồn. 4. Lịch giãn cách cập nhật ngay trên máy. 5. Hết 10 thẻ: mời ôn tiếp hoặc "Luyện lại" thẻ quên. |
| Luồng thay thế | Không có mạng: nhật ký ôn và outbox ghi vào SQLite, đồng bộ `POST /reviews/sync` khi có mạng. "Ôn trước hạn để luyện thi": không ghi vào lịch. |
| Hậu điều kiện | Mỗi thẻ có bậc và ngày ôn kế tiếp mới; số liệu Hôm nay/Hiệu suất cập nhật |

**UC-06 — Học với gia sư AI**

| Mục | Nội dung |
|---|---|
| Tác nhân | Người học; Claude CLI hoặc Codex CLI (tác nhân phụ) |
| Tiền điều kiện | Chủ máy chủ đã đăng nhập CLI và mở quyền gia sư; người học đã bật gia sư; máy chủ có mạng |
| Luồng chính | 1. Chọn tuần/chương (hoặc mục tiêu tự do), nhập mục tiêu. 2. Máy chủ gói tài liệu (≤ 60.000 ký tự) và hồ sơ người học. 3. PROBE: gia sư hỏi 2–3 câu ôn điểm yếu cũ rồi tối đa 5 câu thăm dò; người học trả lời kèm mức tự tin và tự giải thích. 4. PREFS: tối đa 4 câu về thời lượng, độ sâu, kiểu câu hỏi. 5. PLAN: lộ trình dạng sơ đồ node (DAG, 1–16 bước). 6. TEACH: mỗi bước đoán trước → giảng có trích nguồn → câu kiểm tra → đánh dấu trạng thái. 7. DONE: tổng kết, đánh giá mức hiểu 1–5, tối đa 5 thẻ nháp cho điểm yếu. |
| Luồng thay thế | Người học bấm dừng: gia sư có 90 giây để đánh giá phần đã học. Tiến trình CLI chết/mất mạng: bấm "Tiếp tục", máy chủ phát lại nhật ký sự kiện. |
| Ngoại lệ | Gia sư gọi sai pha 3 lần liên tiếp: buổi bị đánh dấu lỗi. CLI mất đăng nhập: báo lỗi, chủ máy chủ đăng nhập lại ở `/admin`. |
| Hậu điều kiện | Đánh giá lưu vào hồ sơ môn; thẻ nháp ở tab Thẻ ôn |
| Quy tắc máy chủ | Nguồn `slide:N`/`capture:N` phải có thật; đáp án ẩn với app; không cho kết thúc khi còn bước chưa kiểm tra |

`[Cần kiểm tra: có thể đặc tả thêm UC-03 (Tải tài liệu) và UC-08 (Mời bạn dùng chung máy chủ) từ
docs/product-brief.md mục 7 nếu hội đồng yêu cầu]`

### 2.8 Yêu cầu phi chức năng

| Mã | Yêu cầu | Cách đáp ứng | Trạng thái |
|---|---|---|---|
| NFR-01 | Ôn tập, xác nhận ảnh, hàng đợi upload chạy được khi không có mạng | SQLite trên máy + outbox, đồng bộ khi có mạng | Có code + test; chưa UAT trên iPhone thật |
| NFR-02 | Tương thích iOS 16.4 trở lên; AI trên máy cần iOS 26+ | Kiểm khả năng thiết bị, lựa chọn không hỗ trợ bị khoá kèm lý do | Chạy trên Simulator; `[Cần số liệu: iPhone thật, phiên bản iOS]` |
| NFR-03 | Dung lượng ứng dụng hợp lý | — | `[Cần số liệu: kích thước IPA và dung lượng sau cài đặt]` |
| NFR-04 | Ảnh chụp gốc không rời iPhone theo mặc định; chỉ gửi chữ OCR | Apple Vision trên máy; OCR máy chủ là lựa chọn chủ động, không lưu ảnh | Có code + test; đã chạy thật (OCR máy chủ) |
| NFR-05 | Khoá API của người học được bảo vệ | Mã hoá AES-256-GCM, chỉ ghi không đọc lại, chặn SSRF với base URL tự khai | Có code + test |
| NFR-06 | Xác thực và phân quyền | JWT access + refresh xoay vòng, rate limit, mọi truy vấn kiểm quyền sở hữu | Có code + test |
| NFR-07 | Xoá dữ liệu | Xoá tài khoản xoá cascade dữ liệu + file; đổi tài khoản xoá cache trên máy | Có code + test; chờ UAT |
| NFR-08 | Dùng được với trình đọc màn hình, vùng chạm đủ lớn | Nhãn trợ năng, nút ≥ 44pt; web quản trị điều hướng bàn phím | Rà theo bộ quy tắc; chưa thử VoiceOver thật |
| NFR-09 | Ngôn ngữ | Giao diện tiếng Việt và tiếng Anh; khớp slide không phân biệt dấu; OCR tiếng Việt | Có code + test |
| NFR-10 | Bền bỉ của buổi gia sư | Mọi sự kiện lưu theo số thứ tự; tiếp tục sau sự cố bằng phát lại | Có code + test; đã chạy thật với Claude |
| NFR-11 | Hiệu năng ingest | Xử lý nền bằng hàng đợi (BullMQ) | `[Cần số liệu: thời gian xử lý tài liệu 30 trang]` |
| NFR-12 | Người dùng chưa đủ tuổi | Không nhắm tới; không thu ngày sinh | `[Chủ dự án xác nhận: có cần ghi rõ giới hạn độ tuổi trong điều khoản không]` |

---

## Chương 3. Công nghệ sử dụng

Chỉ trình bày kỹ các công nghệ có vai trò đặc biệt. Phần nền (Expo/React Native, NestJS, PostgreSQL, Redis,
MinIO, Docker) liệt kê ngắn ở 3.1.

### 3.1 Nền tảng chung (ngắn)

| Thành phần | Công nghệ | Vai trò |
|---|---|---|
| App | Expo 57 / React Native 0.86, Expo Router, SQLite | App iPhone, dữ liệu cục bộ |
| Máy chủ | NestJS, Prisma, PostgreSQL (17 bảng) | API `/v1`, hợp đồng OpenAPI (74 đường dẫn) |
| Việc nền | Redis + BullMQ, tiến trình `deck-worker` | Xử lý tài liệu, sinh thẻ |
| Lưu file | MinIO | File tài liệu, ảnh trang |
| Triển khai | Docker Compose, Caddy (HTTPS), Tailscale | Tự host, truy cập từ xa |

### 3.2 OCR: Apple Vision trên iPhone và Tesseract trên máy chủ

- **Apple Vision** (`VNRecognizeTextRequest`) chạy trên thiết bị, không cần mạng; dùng để đọc chữ trong ảnh chụp
  bảng/vở, qua một Expo module tự viết (`client/modules/vision-ocr`). Đây là lý do ảnh gốc không phải rời máy.
  `[Cần kiểm tra: trích tài liệu Apple Developer về Vision text recognition và các ngôn ngữ hỗ trợ, đặc biệt tiếng Việt]`
- **Tesseract** [22] (`vie+eng`) đọc trang PDF scan không có lớp chữ lúc tải tài liệu; nếu độ tin cậy dưới 50 hoặc
  đọc ra dưới 15 ký tự thì nhờ Claude (haiku) trên máy chủ đọc lại (khi chủ máy chủ bật).
- **OCR máy chủ tuỳ chọn** (`POST /captures/ocr`): ảnh giữ trong bộ nhớ một lượt rồi bỏ, không lưu.

### 3.3 Khớp ảnh chụp với slide

Thuật toán (`server/src/slides/text-matching.ts`): tách chữ OCR và chữ slide thành token, rồi chấm điểm bằng tổ
hợp ba độ đo: **0,35 × cosine** giữa hai vector tần suất token, **0,5 × độ phủ** (tỉ lệ token của ảnh có trong
slide) và **0,15 × hệ số Dice trên bigram** (cụm hai từ liền nhau, bắt cụm từ). Điểm được tính hai lần — giữ dấu và
bỏ dấu tiếng Việt (kể cả "đ") — và lấy điểm cao hơn, để OCR mất dấu vẫn khớp. Lấy 4 slide điểm cao nhất; mức
`HIGH` khi điểm ≥ 0,75, `MEDIUM` khi ≥ 0,4, còn lại `LOW`. Nếu tuần/chương đã chọn chỉ cho mức `LOW` thì tìm trong
cả môn. App hiện 1 gợi ý + 3 lựa chọn; người học luôn quyết định cuối cùng.
Độ chính xác top-1/top-3 chưa đo trên ảnh thật (script `match-eval` mới chạy trên 5 ca tự soạn).

### 3.4 Tích hợp mô hình ngôn ngữ (LLM)

**Sinh thẻ ôn.** Một cổng `LlmPort` với adapter cho nhiều provider: Anthropic, OpenAI, OpenAI-compatible, Gemini,
DeepSeek (khoá API riêng của người học — BYOK), AI hệ thống của máy chủ, và Apple Intelligence trên iPhone
(Foundation Models, iOS 26+). Đầu ra theo schema JSON; máy chủ **kiểm trích đoạn nguồn có thật** trong chữ
nguồn (sai thì đánh dấu `SUSPECT`), khử trùng, và luôn lưu thẻ ở trạng thái nháp.
`[Cần kiểm tra: trích tài liệu Apple Foundation Models framework]`

**Gia sư qua CLI và MCP.** Gia sư chạy bằng Claude CLI hoặc Codex CLI trong container `api`, với **mọi công cụ
dựng sẵn bị tắt** (không shell, không đọc/ghi file, không web). Model chỉ gọi được 9 công cụ của StudySnap qua
Model Context Protocol (MCP) [23]: `probe`, `probe_done`, `ask_pref`, `prefs_done`, `plan_init`, `explain`,
`quiz`, `mark_node`, `finish`. Máy chủ kiểm từng lời gọi (đúng pha, DAG hợp lệ, nguồn có thật…) trước khi đẩy tới
app qua Server-Sent Events. Đây là điểm kỹ thuật cốt lõi: **khung sư phạm do code cưỡng chế, không chỉ do prompt**.

**Lộ trình DAG.** Máy chủ kiểm lộ trình là đồ thị có hướng không chu trình (`server/src/tutor/plan-graph.ts`):
1–16 bước, khoá không trùng, phụ thuộc tồn tại, và không có vòng — phát hiện bằng duyệt theo chiều sâu, đánh dấu
node "đang thăm"; gặp lại một node đang thăm nghĩa là có vòng [24]. App vẽ lộ trình thành sơ đồ node theo tầng
(tầng của một node = độ dài đường phụ thuộc dài nhất dẫn tới nó).
`[Cần kiểm tra: cách xếp tầng trong client/src/domain/plan-layout.ts]`

### 3.5 Thuật toán lập lịch ôn tập

**Hệ Leitner** [25] chia thẻ vào các hộp, nhớ thì lên hộp có khoảng ôn dài hơn, quên thì về hộp đầu.
**SM-2** [26] (SuperMemo, 1987) tính khoảng ôn theo hệ số dễ (ease factor) cập nhật từ điểm tự chấm 0–5.
**FSRS** [11] mô hình hoá xác suất nhớ bằng ba biến (độ khó, độ ổn định, khả năng gợi nhớ) và tối ưu tham số trên
lịch sử ôn của từng người.

**StudySnap dùng biến thể Leitner có điều chỉnh theo độ tự tin** (`client/src/domain/card-review.ts`):

- Bậc 0–3 dùng khoảng 1/3/7/14 ngày (người học tuỳ chỉnh được); từ bậc 4 nhân đôi, tối đa 365 ngày, bậc tối đa 10.
- *Nhớ*: lên một bậc.
- *Mơ hồ*: giữ bậc (tụt một bậc nếu đã tự tin ≥ 4), ôn lại sau khoảng đầu tiên.
- *Quên*: về bậc 0; nếu đã tự tin ≥ 4 thì quay lại sau **12 giờ** thay vì 1 ngày (áp dụng hypercorrection [7]:
  lỗi sai khi tự tin là lỗi đáng sửa sớm nhất).

Lý do không dùng SM-2/FSRS trong MVP: lịch phải tính được trên máy khi offline và dễ giải thích cho người học;
FSRS cần lịch sử ôn đủ dài để tối ưu tham số. Đây là hạn chế đã ghi nhận (Chương 5) và hướng phát triển.

### 3.6 Đồng bộ ngoại tuyến

Mẫu *outbox*: mọi thao tác ghi khi offline (lượt ôn, xác nhận slide, upload) được lưu vào bảng hàng đợi SQLite với
khoá idempotent, gửi lại khi có mạng (`POST /reviews/sync`). Lịch ôn là dữ liệu của thiết bị; máy chủ nhận nhật ký
ôn để gia sư và quản trị dùng. `[Chèn sơ đồ: luồng outbox — từ archify/studysnap-db-dataflow.html]`

### 3.7 Thông báo nhắc học và widget

Thông báo cục bộ (không cần máy chủ đẩy) nhắc ôn khi có thẻ đến hạn; widget iOS hiện số việc đến hạn qua App Group.
`[Cần kiểm tra: chưa kiểm trên iPhone thật]`

### 3.8 Bảo mật khoá API và truy cập ảnh

Khoá API mã hoá AES-256-GCM [27], chỉ hiện 4 ký tự cuối; chặn SSRF bằng cách từ chối base URL trỏ tới địa chỉ nội
bộ. Ảnh slide phục vụ qua liên kết ký HMAC sống 300 giây (`GET /v1/media`), nên dùng được với mọi địa chỉ máy chủ
(LAN, Tailscale, HTTPS).

---

## Chương 4. Thiết kế ứng dụng

Lưu ý cho toàn chương: minh hoạ giao diện bằng **wireframe/mockup hoặc mô tả bằng lời**, không dùng ảnh chụp từ
app đã hoàn thành (ảnh thật để dành cho Chương 5).

### 4.1 Tên và định vị sản phẩm

**Tên:** StudySnap — "snap" (chụp nhanh) gợi thao tác cốt lõi: chụp bài trên lớp; "study" gợi việc biến ảnh đó
thành việc học.

**Tuyên bố giá trị:** *StudySnap giúp sinh viên đại học biến ảnh chụp bảng và slide bài giảng thành thẻ ôn có
nguồn, ôn theo lịch giãn cách ngay cả khi không có mạng, và học với một gia sư AI nhớ chỗ mình còn hổng — trên máy
chủ do chính người học kiểm soát.*

**Slogan gợi ý:** "Chụp một lần, nhớ cả kỳ." `[Chủ dự án xác nhận slogan]`

### 4.2 Nguyên tắc thiết kế cốt lõi

Ba nguyên tắc ("chiếc ghế ba chân"):

1. **Người học luôn quyết** — AI đề xuất, người học xác nhận: không tự gắn slide, thẻ AI chỉ là nháp, mọi thẻ có
   nguồn mở được.
2. **Nhớ lâu hơn là đọc nhiều** — mọi tính năng hướng tới gợi nhớ chủ động và ôn giãn cách, không tới việc tích
   trữ thêm tài liệu.
3. **Riêng tư và không phụ thuộc mạng** — ảnh không rời máy theo mặc định, ôn được khi offline, dữ liệu ở máy chủ
   của người học.

**Cân nhắc giữa các nguyên tắc** (phần hội đồng đánh giá cao):

- *Tự động hoá vs người học quyết.* Tự gắn ảnh vào slide nhanh hơn (phục vụ nguyên tắc 2: ít ma sát) nhưng gắn sai
  sẽ làm thẻ sai nguồn. Chọn luôn bắt người học xác nhận (D-10), bù lại bằng 1 gợi ý + 3 lựa chọn để chỉ mất một chạm.
- *Thẻ AI vs chất lượng thẻ.* Cho thẻ AI vào thẳng lịch ôn sẽ nhanh, nhưng thẻ sai hoặc thừa làm loãng việc ôn.
  Chọn thẻ nháp + duyệt; chấp nhận thêm một bước, và giảm chi phí bước đó bằng thao tác Giữ / Sửa / Bỏ.
- *Gia sư mạnh vs riêng tư/offline.* Gia sư cần LLM lớn nên phải chạy trên máy chủ và gửi chữ slide tới nhà cung cấp
  model — đi ngược nguyên tắc 3. Giải pháp: gia sư là tính năng chủ động bật, chạy trên máy chủ tự host, chỉ gửi chữ
  (không gửi ảnh), và màn "AI" nói rõ dữ liệu nào đi đâu.
- *Gia sư dẫn dắt vs linh hoạt.* Khung pha cưỡng chế bảo đảm có kiểm tra, nhưng người học không hỏi tự do giữa buổi
  được (điểm yếu so với chat AI).
- *Động lực vs áp lực.* Không có bảng xếp hạng: so sánh với bạn bè có thể tăng động lực nhưng gây áp lực cho người
  học yếu và không phù hợp nhóm nhỏ dùng chung máy chủ. Chuỗi ngày học được thiết kế "nghỉ 1 ngày vẫn giữ chuỗi"
  để không phạt người học vì một ngày bận. `[Chủ dự án xác nhận: bỏ bảng xếp hạng là chủ ý]`

### 4.3 Thiết kế trải nghiệm học tập

#### 4.3.1 Ấn tượng ban đầu (5 phút đầu)

Trong năm phút đầu, người học cần thấy giá trị trước khi phải cấu hình nhiều. Thiết lập lần đầu gồm năm bước có
thanh tiến trình, mỗi bước chỉ hỏi một việc. Bước khó nhất với người không rành kỹ thuật là kết nối máy chủ, nên app
kiểm tra kết nối ngay và nói lỗi bằng lời thường ("Bật Tailscale trên cả iPhone và máy chủ", "Dùng https://") thay vì
"Network error". Bước chọn cách AI soạn thẻ giải thích dữ liệu đi đâu với từng lựa chọn; bước tạo môn đầu tiên bỏ
qua được.

Sau thiết lập, người học không gặp một màn trống mà gặp tab **Hôm nay** với một thẻ lớn "Việc tiếp theo" và danh
sách "Bắt đầu (n/5)": tạo môn → tải tài liệu → chụp ảnh đầu tiên → duyệt thẻ nháp → ôn lượt đầu. Mục tiêu là trong
phiên đầu, người học đi trọn một vòng từ tài liệu tới lượt ôn đầu tiên. Không có bài kiểm tra xếp lớp: trình độ của
người học được đo theo từng chủ đề trong pha thăm dò của gia sư, không đo một lần lúc vào app.

`[Cần số liệu: thời gian thực tế để người mới đi hết 5 bước "Bắt đầu" — đo khi đánh giá với người dùng]`

#### 4.3.2 Vòng lặp học tập chính

Vòng lặp hằng ngày có bốn nhịp. **Thu thập**: trên lớp, người học chụp bảng; ảnh được đọc chữ trên máy và gắn vào
slide người học chọn. **Chuyển hoá**: AI soạn vài thẻ nháp từ ảnh và slide; tối hôm đó người học duyệt — giữ, sửa
hoặc bỏ. **Luyện tập**: mỗi ngày, thông báo nhắc có thẻ đến hạn; người học ôn một phiên tối đa 10 thẻ, mỗi thẻ phải
tự nhớ và nói mức chắc chắn trước khi lật. **Phản hồi và điều chỉnh**: tự chấm Nhớ / Mơ hồ / Quên đổi lịch ôn ngay;
thẻ hay quên hiện ở màn Hiệu suất học.

Vòng lặp sâu hơn chạy theo tuần: với chương khó, người học mở một buổi gia sư. Gia sư bắt đầu bằng ôn điểm yếu buổi
trước, thăm dò, lập lộ trình, dạy và kiểm tra từng bước, rồi viết thẻ cho chỗ còn hổng. Những thẻ đó vào cùng lịch ôn,
và kết quả ôn lại thành đầu vào cho buổi gia sư sau.

`[Chèn sơ đồ: vòng lặp học tập — dùng sơ đồ "Vòng nhớ khép kín" trong docs/product-brief.md mục 6.3]`

#### 4.3.3 Lộ trình học và tiến độ

Nội dung tổ chức thành **Môn → Tuần hoặc Chương → Tài liệu → Slide**, cùng với **Ảnh chụp** và **Thẻ ôn** gắn vào
tuần/chương. Có ba loại môn cho ba kiểu học: *Đầy đủ* (có slide), *Ảnh chụp phụ trợ* (chỉ ghi vở), *Gia sư tự do*
(chỉ học với gia sư theo mục tiêu). Không có điều kiện mở khoá bài: người học đại học tự quyết học chương nào; lộ
trình có điều kiện nằm *bên trong* buổi gia sư (bước sau phụ thuộc bước trước trong DAG).

Người học theo dõi tiến bộ ở ba nơi: lịch tháng trên Hôm nay (ngày có ôn/có chụp), màn Hiệu suất học (độ thuộc mới /
đang học / vững, tỉ lệ nhớ 8 tuần, tự đánh giá đúng, thẻ hay quên, mức sẵn sàng thi) và sơ đồ lộ trình của từng buổi
gia sư (trạng thái từng node).

### 4.4 Cấu trúc nội dung và hoạt động học tập

**Nguồn nội dung**: không có ngân hàng câu hỏi soạn sẵn; nội dung là tài liệu của chính người học. Thẻ ôn có bốn nguồn:
AI từ ảnh chụp, AI từ một slide, gia sư viết cuối buổi, người học tự viết.

**Dạng hoạt động**:

| Hoạt động | Hình thức | Chấm điểm |
|---|---|---|
| Thẻ ôn | Hỏi–đáp, tự nhớ rồi lật | Người học tự chấm 3 mức + mức chắc chắn 1–5 |
| Câu đoán trước (`predict`) của gia sư | Trắc nghiệm 2–5 lựa chọn hoặc tự luận ngắn | Không chấm; dùng để kích hoạt kiến thức |
| Câu kiểm tra (`check`) của gia sư | Trắc nghiệm hoặc tự luận, đòi vận dụng | Gia sư đánh giá dựa trên đáp án ẩn, mức tự tin 4 nấc và phần tự giải thích |
| Câu thăm dò (`probe`) | Trắc nghiệm hoặc tự luận | Dùng để xác định điểm xuất phát |
| Đánh giá cuối buổi | Mức hiểu 1–5 theo thang có mô tả | Gia sư tự chấm, căn cứ kết quả `check` (chưa đối chiếu với điểm thi) |

**Quản lý nội dung**: người học duyệt mọi thẻ AI; thẻ đã duyệt vẫn bỏ được sau này (giữ lịch sử ôn). Chủ máy chủ có
web `/admin` để xem và sửa dữ liệu. Không có phân hệ giáo viên. Danh sách đầy đủ trường dữ liệu của thẻ: Phụ lục.

### 4.5 Cơ chế tạo động lực

- **Chuỗi ngày học**: số ngày liên tiếp có ôn; nghỉ 1 ngày vẫn giữ chuỗi — nhằm khuyến khích ôn phân tán (nguyên
  tắc 2) mà không phạt một ngày bận.
- **"Bắt đầu (n/5)"**: danh sách tự tích cho người mới, dẫn qua đủ một vòng học.
- **Mức sẵn sàng thi**: "Thi sau 15 ngày · 24/25 thẻ chưa vững" — động lực gắn với mục tiêu thật (kỳ thi) thay vì điểm ảo.
- **Không có** điểm thưởng, huy hiệu, bảng xếp hạng (lý do ở 4.2).

### 4.6 Luồng màn hình (Screen Flow)

Năm tab: **Hôm nay · Môn học · Chụp · Thẻ ôn · Ôn tập**. Từ Hôm nay mở Hiệu suất học, Cài đặt, AI. Từ Môn học mở
chi tiết môn → tuần/chương → tài liệu → xem slide toàn màn hình; mở buổi gia sư → lộ trình toàn màn hình. Từ Chụp →
màn xác nhận slide. Luồng thiết lập lần đầu: Chào mừng → Địa chỉ máy chủ → Đăng nhập → AI soạn thẻ → Môn đầu tiên → Hôm nay.

`[Chèn sơ đồ: screen flow toàn app (26 màn hình) — danh sách route ở docs/product-brief.md mục 13]`
`[Chèn wireframe: Hôm nay, Chụp + xác nhận slide, Ôn tập (mặt trước/sau thẻ), Gia sư (chat + sơ đồ lộ trình), Hiệu suất học]`

### 4.7 Luồng người dùng (User Flow)

Ba luồng mục tiêu, mỗi luồng vẽ riêng (khác screen flow):

1. **"Từ buổi học trên lớp tới thẻ ôn"**: mở Chụp → chụp → (OCR) → chọn slide/không gắn → (AI soạn) → tab Thẻ ôn →
   Giữ/Sửa/Bỏ. Điểm quyết định: OCR trên máy hay máy chủ; khớp đúng tuần hay ngoài tuần; online hay offline.
2. **"Hoàn thành một phiên ôn"**: thông báo hoặc Việc tiếp theo → Ôn tập → (lặp 10 thẻ: chọn mức chắc chắn → lật →
   tự chấm) → ôn tiếp / luyện lại thẻ quên / kết thúc.
3. **"Học một chương khó với gia sư"**: chọn chương + mục tiêu → thăm dò → điều kiện học → lộ trình → dạy/kiểm tra từng
   bước → kết thúc → duyệt thẻ gia sư viết.

`[Chèn sơ đồ: user flow cho 3 luồng trên; gợi ý dùng archify/studysnap-user-journey.html và các sơ đồ Mermaid UC-02,
UC-04, UC-06 trong docs/product-brief.md]`

### 4.8 Phản hồi cho người dùng (Feedback)

| Tình huống | Phản hồi hiện có |
|---|---|
| Trả lời thẻ ôn | Lật thẻ hiện đáp án và nguồn (mở slide gốc); lịch ôn kế tiếp đổi ngay |
| Trả lời sai câu kiểm tra của gia sư | Gia sư chỉ ra chỗ nhầm dựa trên phần tự giải thích, giảng lại theo cách khác, hỏi lại |
| Tiến bộ trong buổi gia sư | Node trên sơ đồ lộ trình đổi trạng thái (Chưa biết → Lung lay → Đã dạy → Đã kiểm tra) |
| Lỗi kết nối | Lời khuyên bằng lời thường cho từng nguyên nhân |
| Nhắc học | Thông báo cục bộ khi có thẻ đến hạn; widget số việc đến hạn |
| Hiệu ứng âm thanh / rung | **Chưa có** (không dùng haptics, không có âm thanh) `[Chủ dự án xác nhận: có bổ sung rung nhẹ khi hết phiên ôn không, hay ghi vào hướng phát triển]` |

### 4.9 Thiết kế kỹ thuật

**Kiến trúc tổng thể.** Ba khối: app iPhone (UI, SQLite, Apple Vision/Apple Intelligence), máy chủ tự host trong
Docker (API NestJS, deck-worker, PostgreSQL, Redis, MinIO, Claude/Codex CLI, web `/admin`) và provider AI ngoài.
`[Chèn sơ đồ: kiến trúc tổng thể — archify/studysnap-runtime-architecture.html hoặc Mermaid ở docs/product-brief.md mục 4]`

**Cơ sở dữ liệu.** 17 bảng PostgreSQL (19 migration); phía app là SQLite (cache thẻ, outbox, nhật ký ôn).
`[Chèn sơ đồ: ERD — archify/studysnap-database-erd.html (sinh từ server/prisma/schema.prisma); ERD đầy đủ để Phụ lục,
trong chương chỉ giữ các bảng chính: users, courses, weeks, decks, slides, captures, cards, card_reviews,
tutor_sessions, tutor_plan_nodes, tutor_events]`

**Biểu đồ trình tự** (chỉ những biểu đồ giúp hiểu hệ thống):
- Chụp bài → khớp slide → sinh thẻ `[Chèn sơ đồ: Mermaid UC-04 trong docs/product-brief.md]`
- Một buổi gia sư `[Chèn sơ đồ: Mermaid mục 6.2 trong docs/product-brief.md]`
- Đồng bộ ôn tập offline → online `[Chèn sơ đồ: cần vẽ mới từ client/src/domain/card-review.ts và POST /reviews/sync]`

**Biểu đồ trạng thái**: pha gia sư PROBE → PREFS → PLAN → TEACH → DONE; vòng đời thẻ DRAFT → ACCEPTED/REJECTED.
`[Chèn sơ đồ: Mermaid UC-06 trong docs/product-brief.md + vẽ mới vòng đời thẻ]`

---

## Chương 5. Thực nghiệm và đánh giá

### 5.1 Sản phẩm

Trình bày theo mức độ cốt lõi, không theo thứ tự mở app. Phần chữ là chính, ảnh chỉ minh hoạ. Ảnh phải chụp theo
cách dùng thật: dữ liệu của một môn thật, sau vài ngày sử dụng, không phải màn hình toàn số 0.

`[Cần số liệu: trước khi chụp, dùng app thật ít nhất 1–2 tuần với 1–2 môn thật để có lịch sử ôn, tỉ lệ nhớ, thẻ hay quên]`

**5.1.1 Ôn tập.** Màn ôn hiện câu hỏi của thẻ, thanh chọn mức chắc chắn 1–5 và nút lật chỉ bật sau 3 giây. Lật thẻ
hiện đáp án, trích đoạn nguồn, nút mở slide gốc và ba nút Nhớ / Mơ hồ / Quên. Sau 10 thẻ, app mời ôn tiếp hoặc luyện
lại các thẻ vừa quên. Lọc được theo môn; chế độ "Ôn trước hạn để luyện thi" không ghi vào lịch.
`[Chèn ảnh: mặt trước thẻ khi đang chọn mức chắc chắn]`
`[Chèn ảnh: mặt sau thẻ — người học vừa chọn "Quên" với mức tự tin 4, hiện nguồn slide]`

**5.1.2 Chụp bài và xác nhận slide.** `[Viết mô tả chi tiết theo docs/product-brief.md mục 5.4]`
`[Chèn ảnh: màn xác nhận với gợi ý mức MEDIUM "Ở Chương 2" và 3 lựa chọn khác, chụp từ ảnh bảng thật]`

**5.1.3 Duyệt thẻ nháp.** `[Viết mô tả theo mục 5.5]`
`[Chèn ảnh: tab Thẻ ôn "Nháp" có một thẻ SUSPECT và một thẻ tốt]`

**5.1.4 Gia sư AI.** `[Viết mô tả theo mục 5.9 và 6.2]`
`[Chèn ảnh: người học trả lời sai một câu check hợp lý kèm tự giải thích, gia sư chỉ ra chỗ nhầm và giảng lại]`
`[Chèn ảnh: sơ đồ lộ trình toàn màn hình giữa buổi, có node đủ các trạng thái]`
`[Chèn ảnh: màn kết thúc buổi với đánh giá và thẻ nháp]`

**5.1.5 Hôm nay và Hiệu suất học.** `[Viết mô tả theo mục 5.7, 5.8]`
`[Chèn ảnh: Hôm nay có thẻ đến hạn và lịch tháng có dữ liệu nhiều ngày]`
`[Chèn ảnh: Hiệu suất học của một môn có tỉ lệ nhớ 8 tuần, thẻ hay quên, sẵn sàng thi, tóm tắt gia sư]`

**5.1.6 Màn AI, thiết lập lần đầu, web quản trị.** Trình bày ngắn ở cuối.
`[Chèn ảnh: màn AI; một bước thiết lập có lời khuyên kết nối; /admin tab Tổng quan và Phiên gia sư]`

### 5.2 Kiểm thử

**Kiểm thử tự động** (05/12/2026, Đợt 21): server 401/401 test, client 201/201 test, `pnpm typecheck` pass.
Các phần có test: luật pha gia sư, kiểm DAG, kiểm nguồn, chặn kết thúc, ẩn đáp án, hồ sơ người học, lập lịch ôn,
khớp slide, sinh/kiểm thẻ, mã hoá khoá, chặn SSRF, quyền sở hữu.
`[Cần số liệu: chạy lại pnpm test ngay trước khi nộp và cập nhật số test]`

**Ca kiểm thử chức năng chính** (đã chạy thật theo `docs/status.md`):

| Mã | Chức năng | Môi trường | Kết quả |
|---|---|---|---|
| TC-01 | Thiết lập lần đầu bước 1–5 với máy chủ thật | iOS Simulator (iPhone 17) | Đạt (05/12) |
| TC-02 | Hôm nay hiện 27 thẻ đến hạn và lịch tháng | iOS Simulator | Đạt (05/12) |
| TC-03 | OCR máy chủ với ảnh tiếng Việt; tệp PDF bị từ chối 400 | HTTP | Đạt (17/11) |
| TC-04 | Hai buổi gia sư Claude thật: buổi 2 mở đầu đúng điểm yếu buổi 1 | Docker + Claude CLI | Đạt (19/11) |
| TC-05 | OCR trang scan bằng Tesseract, dự phòng Claude khi tin cậy < 50 | Docker | Đạt (23/11) |
| TC-06 | Khớp ảnh không dấu ra trang bài tập chương khác | Docker | Đạt (23/11) |
| TC-07 | Ảnh qua `/v1/media` với localhost, LAN, Tailscale; liên kết bị sửa → 403 | HTTP | Đạt (29/11) |
| TC-08 | Hiệu suất học theo môn | iOS Simulator | Đạt (05/12) |
| TC-09 | `/admin` 6 tab ở 1280px và 390px, không tràn; 401/403 khi sai quyền | HTTP + trình duyệt headless | Đạt (05/12) |

`[Cần kiểm tra: ghi phiên bản iOS của Simulator (xcrun simctl list) và phiên bản Xcode]`

**Thiết bị và hệ điều hành.** Đã thử: iOS Simulator (iPhone 17) trên macOS. **Chưa thử trên iPhone thật** — camera,
Vision OCR, offline → online, thông báo, widget, Apple Intelligence chưa được kiểm trên thiết bị.
`[Cần số liệu: UAT trên ít nhất một iPhone cũ và một iPhone mới, ghi model + phiên bản iOS]`

**Kiểm thử hiệu năng** `[Cần số liệu: thời gian xử lý tài liệu 30 trang; thời gian từ chụp tới có thẻ nháp; độ trễ
lượt đầu của gia sư; dung lượng IPA; bộ nhớ khi ôn 100 thẻ]`

**Đo chất lượng AI** `[Cần số liệu: độ chính xác khớp slide top-1/top-3 trên ~20 ảnh thật bằng script match-eval;
tỉ lệ thẻ AI được giữ (Accept rate); tỉ lệ thẻ SUSPECT]`

**Chưa kiểm chứng** (ghi trung thực): iPhone thật; khoá API thật của các provider BYOK; buổi gia sư Codex; buổi Claude
trọn vẹn tới `finish` trên app; VoiceOver thật; triển khai production trên VPS.

### 5.3 Đánh giá với người dùng thật

[Phần này sẽ được bổ sung sau.]

### 5.4 Hạn chế và hướng phát triển

`[Viết từ docs/product-brief.md mục 9 và 6.7: chỉ iPhone; cần tự host; lịch ôn chưa thích nghi (hướng: FSRS);
gia sư không có ô hỏi tự do, chỉ đọc chữ, cá nhân hoá phần lớn nằm ở prompt; chưa có số đo hiệu quả học tập; rủi ro
điều khoản khi dùng gói thuê bao cá nhân cho người khác; không có rung/âm thanh phản hồi]`

---

## Phụ lục (đề xuất nội dung)

- A. ERD đầy đủ 17 bảng `[Chèn sơ đồ: archify/studysnap-database-erd.html]`
- B. Danh sách 74 đường dẫn API (trích `contracts/openapi.yaml`)
- C. Ma trận yêu cầu FR-01…FR-23 và trạng thái (`docs/architecture.md`)
- D. Prompt gia sư theo pha (`server/src/tutor/prompts/*.md`) và schema 9 công cụ
- E. Quyết định thiết kế D-01…D-16 (`docs/architecture.md` mục 1.2)
- F. Phiếu khảo sát và kết quả `[Cần số liệu]`

---

## Tài liệu tham khảo

`[Cần kiểm tra: đối chiếu từng mục với bản gốc (năm, tập, số, trang, DOI) và chuyển sang chuẩn trích dẫn của trường]`

[1] H. Ebbinghaus, *Über das Gedächtnis*. Leipzig: Duncker & Humblot, 1885. (Bản tiếng Anh: *Memory: A Contribution
to Experimental Psychology*, 1913.)

[2] N. J. Cepeda, H. Pashler, E. Vul, J. T. Wixted, D. Rohrer, "Distributed practice in verbal recall tasks: A review
and quantitative synthesis," *Psychological Bulletin*, vol. 132, no. 3, pp. 354–380, 2006.

[3] J. Dunlosky, K. A. Rawson, E. J. Marsh, M. J. Nathan, D. T. Willingham, "Improving students' learning with
effective learning techniques," *Psychological Science in the Public Interest*, vol. 14, no. 1, pp. 4–58, 2013.

[4] H. L. Roediger III, J. D. Karpicke, "Test-enhanced learning: Taking memory tests improves long-term retention,"
*Psychological Science*, vol. 17, no. 3, pp. 249–255, 2006.

[5] B. S. Bloom, "The 2 sigma problem: The search for methods of group instruction as effective as one-to-one
tutoring," *Educational Researcher*, vol. 13, no. 6, pp. 4–16, 1984.

[6] M. T. H. Chi, N. de Leeuw, M.-H. Chiu, C. LaVancher, "Eliciting self-explanations improves understanding,"
*Cognitive Science*, vol. 18, no. 3, pp. 439–477, 1994.

[7] B. Butterfield, J. Metcalfe, "Errors committed with high confidence are hypercorrected," *Journal of Experimental
Psychology: Learning, Memory, and Cognition*, vol. 27, no. 6, pp. 1491–1494, 2001.

[8] L. E. Richland, N. Kornell, L. S. Kao, "The pretesting effect: Do unsuccessful retrieval attempts enhance
learning?," *Journal of Experimental Psychology: Applied*, vol. 15, no. 3, pp. 243–257, 2009.

[9] K. VanLehn, "The relative effectiveness of human tutoring, intelligent tutoring systems, and other tutoring
systems," *Educational Psychologist*, vol. 46, no. 4, pp. 197–221, 2011.

[10] Anki Manual, "Deck Options — FSRS," docs.ankiweb.net. https://docs.ankiweb.net/deck-options.html
`[Cần kiểm tra: ngày truy cập]`

[11] Open Spaced Repetition, "FSRS4Anki," GitHub. https://github.com/open-spaced-repetition/fsrs4anki ; bài báo gốc:
J. Ye, J. Su, Y. Cao, "A stochastic shortest path algorithm for optimizing spaced repetition scheduling," *Proc. ACM
SIGKDD*, 2022. `[Cần kiểm tra: trang và DOI]`

[12] Quizlet, "Quizlet launches advanced AI-powered tools for next-gen studying," thông cáo báo chí, 2023 (PR Newswire).
`[Cần kiểm tra: thay bằng trang chính thức trên quizlet.com nếu có]`

[13] THE Journal, "Quizlet Adds AI-Powered Tools for Active Practice, Note-taking," 13/02/2026.

[14] RemNote, "AI Flashcards & Quizzes," https://www.remnote.com/feature/ai-flashcards ; "AI Create Flashcards
(PDF to cards)," https://remnote.com/pdf_to_cards `[Cần kiểm tra: ngày truy cập]`

[15] Google, "6 ways to use NotebookLM to master any subject," The Keyword (blog.google), 2025.
https://blog.google/technology/google-labs/notebooklm-student-features/

[16] OpenAI, "Introducing study mode," 29/07/2025. https://openai.com/index/chatgpt-study-mode/

[17] Common Sense Media, "AI Risk Assessment: Khanmigo." https://www.commonsensemedia.org/ai-ratings/khanmigo
`[Cần kiểm tra: năm]`

[18] Chalkbeat, "The problem with an AI tutor: Students don't want to use it," 25/08/2026.
`[Cần kiểm tra: trích nghiên cứu gốc mà bài báo dẫn]`

[19] H. Bastani, O. Bastani, A. Sungu, H. Ge, Ö. Kabakcı, R. Mariman, "Generative AI without guardrails can harm
learning: Evidence from high school mathematics," *Proceedings of the National Academy of Sciences*, 2025.
`[Cần kiểm tra: tập, số, DOI]`

[20] A. Cavoukian, "Privacy by Design: The 7 Foundational Principles," Information and Privacy Commissioner of
Ontario, 2009.

[21] M. Kleppmann, A. Wiggins, P. van Hardenberg, M. McGranaghan, "Local-first software: You own your data, in spite
of the cloud," *Proc. ACM SIGPLAN Onward!*, 2019.

[22] R. Smith, "An overview of the Tesseract OCR engine," *Proc. ICDAR*, 2007.

[23] Anthropic, "Model Context Protocol — Specification." https://modelcontextprotocol.io `[Cần kiểm tra: phiên bản đặc tả]`

[24] T. H. Cormen, C. E. Leiserson, R. L. Rivest, C. Stein, *Introduction to Algorithms*, 3rd ed. MIT Press, 2009,
mục 22.3–22.4 (DFS và sắp xếp tô-pô).

[25] S. Leitner, *So lernt man lernen*. Freiburg: Herder, 1972.

[26] P. A. Woźniak, "Optimization of learning," luận văn thạc sĩ, Đại học Công nghệ Poznań, 1990; mô tả SM-2 tại
https://super-memory.com/english/ol/sm2.htm `[Cần kiểm tra]`

[27] M. Dworkin, "Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM) and GMAC," NIST SP
800-38D, 2007.
