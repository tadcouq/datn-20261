# Chương 2. Phân tích yêu cầu (bản nháp)

Nguồn: `thesis-draft.md` mục 2.5–2.8, `product-brief.md` mục 5–7, `architecture.md` (FR-01…FR-23) và mã nguồn.
Mỗi sơ đồ kèm mã PlantUML; bạn dán vào https://www.plantuml.com/plantuml, draw.io (Arrange > Insert > Advanced >
PlantUML) hoặc tiện ích PlantUML của VS Code để xuất ảnh PNG rồi chèn vào Word. Mình không tự xuất ảnh được trong
môi trường này.

---

Chương 1 đã xác định khoảng trống giữa việc ghi lại nội dung trên lớp và việc ôn tập, đồng thời rút ra các nguyên tắc
thiết kế từ cơ sở lý thuyết. Chương 2 chuyển các nguyên tắc đó thành yêu cầu cụ thể của hệ thống. Chương trình bày
các tác nhân ở mục 2.1, tổng quan chức năng qua biểu đồ use case ở mục 2.2, các quy trình nghiệp vụ chính ở mục 2.3,
đặc tả chi tiết sáu use case quan trọng ở mục 2.4 và các yêu cầu phi chức năng ở mục 2.5.

## 2.1 Tác nhân

**Bảng 2.1** Các tác nhân của hệ thống

| Tác nhân | Vai trò | Kênh tương tác |
|---|---|---|
| Người học | Sinh viên dùng ứng dụng hằng ngày: tạo môn học, tải tài liệu, chụp bài, duyệt thẻ, ôn tập, học với gia sư, xem tiến độ | Ứng dụng iPhone |
| Thành viên nhóm | Người học dùng chung máy chủ của một bạn trong nhóm; có mọi chức năng của người học, thêm chức năng xem môn học được chia sẻ | Ứng dụng iPhone |
| Chủ máy chủ | Người cài đặt và vận hành máy chủ cho nhóm: cấp quyền dùng gia sư, theo dõi người dùng, chi phí và nhật ký | Trang quản trị web |
| Dịch vụ AI (tác nhân phụ) | Nhà cung cấp mô hình ngôn ngữ qua khoá API, công cụ dòng lệnh Claude hoặc Codex trên máy chủ, Apple Intelligence trên iPhone | API, tiến trình trên máy chủ |

Thành viên nhóm là trường hợp đặc biệt của người học, nên được biểu diễn bằng quan hệ kế thừa trong biểu đồ use case.
Chủ máy chủ đồng thời cũng có thể là một người học.

## 2.2 Tổng quan chức năng

### 2.2.1 Biểu đồ use case tổng quát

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

Người học là tác nhân chính với tám nhóm chức năng. **Thiết lập lần đầu** đưa người học qua năm bước: kết nối máy
chủ, đăng nhập, chọn cách AI soạn thẻ và tạo môn học đầu tiên. **Quản lý môn học và tài liệu** cho phép tạo môn theo ba
loại (đầy đủ, chỉ ghi chép ảnh, gia sư tự do), chia theo tuần hoặc chương, đặt ngày thi và tải slide bài giảng.
**Chụp bài và thẻ ôn** là luồng chính trên lớp. **Ôn tập** diễn ra hằng ngày theo lịch giãn cách. **Học với gia sư AI**
dành cho những chương khó. **Xem tiến độ học tập** gồm màn Hôm nay và màn Hiệu suất học. **Cấu hình AI** cho phép chọn
nơi AI chạy (trên iPhone, trên máy chủ hoặc bằng khoá API riêng). Thành viên nhóm có thêm chức năng xem môn học được
chia sẻ. Chủ máy chủ quản trị hệ thống qua trang web.

### 2.2.2 Biểu đồ use case phân rã "Quản lý môn học và tài liệu"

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

### 2.2.3 Biểu đồ use case phân rã "Chụp bài và thẻ ôn"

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

### 2.2.4 Biểu đồ use case phân rã "Ôn tập"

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

### 2.2.5 Biểu đồ use case phân rã "Học với gia sư AI"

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
này do máy chủ kiểm soát (xem mục 2.4.4).

### 2.2.6 Biểu đồ use case phân rã "Quản trị máy chủ"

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

## 2.3 Quy trình nghiệp vụ

### 2.3.1 Vòng học từ giảng đường đến ôn tập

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

### 2.3.2 Buổi học với gia sư AI và vòng phản hồi về ôn tập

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

## 2.4 Đặc tả use case

Sáu use case được chọn là những chức năng tạo nên vòng học của sản phẩm.

### 2.4.1 Đặc tả use case "Chụp bài và xác nhận slide"

**Bảng 2.2** Đặc tả use case Chụp bài và xác nhận slide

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

### 2.4.2 Đặc tả use case "Duyệt thẻ nháp"

**Bảng 2.3** Đặc tả use case Duyệt thẻ nháp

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

### 2.4.3 Đặc tả use case "Ôn tập"

**Bảng 2.4** Đặc tả use case Ôn tập

| Mục | Nội dung |
|---|---|
| Mã, tên | UC-03 Ôn tập |
| Tác nhân | Người học |
| Tiền điều kiện | Có thẻ đã duyệt đến hạn, hoặc người học chọn Ôn trước hạn |
| Luồng chính | 1. Người học mở màn Ôn tập, từ thông báo nhắc ôn hoặc từ mục Việc tiếp theo. 2. Người học có thể lọc theo môn học. 3. Với mỗi thẻ (tối đa 10 thẻ mỗi phiên): đọc câu hỏi, chọn mức tự tin từ 1 đến 5, chờ ít nhất 3 giây, lật thẻ, tự chấm Nhớ, Mơ hồ hoặc Quên. 4. Lịch ôn của thẻ được cập nhật ngay trên máy. 5. Hết phiên, hệ thống mời ôn tiếp hoặc luyện lại các thẻ đã quên. |
| Luồng thay thế | 3a. Người học xem slide nguồn sau khi lật thẻ. 4a. Không có mạng: kết quả ôn được ghi vào cơ sở dữ liệu trên máy và đồng bộ khi có mạng. 1a. Ôn trước hạn để luyện thi: kết quả không làm thay đổi lịch ôn. |
| Hậu điều kiện | Mỗi thẻ có bậc và ngày ôn kế tiếp mới; số liệu ở màn Hôm nay và Hiệu suất học được cập nhật |
| Quy tắc | Thẻ bị chấm Quên khi người học đã chọn mức tự tin từ 4 trở lên được ôn lại sau 12 giờ thay vì 1 ngày |

### 2.4.4 Đặc tả use case "Học với gia sư AI"

**Bảng 2.5** Đặc tả use case Học với gia sư AI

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

### 2.4.5 Đặc tả use case "Tải tài liệu môn học"

**Bảng 2.6** Đặc tả use case Tải tài liệu môn học

| Mục | Nội dung |
|---|---|
| Mã, tên | UC-05 Tải tài liệu môn học |
| Tác nhân | Người học |
| Tiền điều kiện | Đã có môn học loại Đầy đủ với ít nhất một tuần/chương |
| Luồng chính | 1. Người học chọn tuần/chương và chọn tệp PDF hoặc PPTX từ iPhone. 2. Ứng dụng tải tệp lên máy chủ. 3. Máy chủ đưa tệp vào hàng đợi xử lý nền. 4. Tiến trình xử lý chuyển PPTX sang PDF, tách từng trang thành ảnh và trích chữ; trang dạng ảnh quét được nhận dạng chữ bằng Tesseract. 5. Tài liệu chuyển sang trạng thái sẵn sàng; người học xem được từng slide. |
| Luồng thay thế | 2a. Mất mạng: tệp chờ trong hàng đợi tải lên trên máy. 4a. Tệp hỏng hoặc không hỗ trợ: tài liệu chuyển sang trạng thái lỗi, người học được thông báo và có thể tải lại. |
| Hậu điều kiện | Các slide có ảnh và chữ, sẵn sàng để khớp ảnh chụp và sinh thẻ |

Giới hạn kích thước tệp mặc định là 50 MB, cấu hình bằng biến môi trường `MAX_DECK_UPLOAD_BYTES`.

### 2.4.6 Đặc tả use case "Chia sẻ môn học trong nhóm"

**Bảng 2.7** Đặc tả use case Chia sẻ môn học trong nhóm

| Mục | Nội dung |
|---|---|
| Mã, tên | UC-06 Chia sẻ môn học trong nhóm |
| Tác nhân | Người học (người chia sẻ); Thành viên nhóm (người xem); Chủ máy chủ |
| Tiền điều kiện | Người chia sẻ và người xem có tài khoản trên cùng một máy chủ; chủ máy chủ đang mở tính năng chia sẻ môn học |
| Luồng chính | 1. Người chia sẻ mở một môn học loại Đầy đủ hoặc Ghi chép ảnh và bật Chia sẻ với máy chủ. 2. Môn học xuất hiện trong mục Được chia sẻ của mọi thành viên khác trên máy chủ. 3. Thành viên mở môn học và xem các tuần/chương, tài liệu, slide và thẻ ôn đã duyệt của môn đó. |
| Luồng thay thế | 1a. Người chia sẻ tắt chia sẻ hoặc lưu trữ môn học: môn học không còn hiển thị với các thành viên. 1b. Chủ máy chủ tắt tính năng chia sẻ trên toàn máy chủ hoặc ẩn một môn học: môn học không còn hiển thị. |
| Hậu điều kiện | Thành viên xem được môn học ở chế độ chỉ đọc, không sửa và không xoá được |
| Quy tắc | Chỉ tài liệu, slide và thẻ đã duyệt được chia sẻ. Ảnh chụp, chữ nhận dạng, dữ liệu gia sư và lịch sử ôn tập không bao giờ được chia sẻ. Môn Gia sư tự do không chia sẻ được. Một môn học không chia sẻ được hiển thị như "không tồn tại" với người khác |

## 2.5 Yêu cầu phi chức năng

**Bảng 2.8** Yêu cầu phi chức năng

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

---

Chương này đã xác định bốn tác nhân, mười nhóm chức năng và sáu use case trọng tâm của hệ thống. Hai quy trình nghiệp
vụ chính cho thấy cách các chức năng nối thành một vòng học: từ ảnh chụp trên lớp đến thẻ ôn, và từ buổi gia sư trở
lại lịch ôn. Các yêu cầu phi chức năng tập trung vào hoạt động ngoại tuyến, quyền riêng tư và khả năng tự vận hành.
Chương 3 sẽ trình bày các công nghệ được lựa chọn để đáp ứng những yêu cầu này.
