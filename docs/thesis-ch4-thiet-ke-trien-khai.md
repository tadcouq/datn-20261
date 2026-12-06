# Chương 4. Thiết kế và triển khai (bản nháp)

Nguồn: `thesis-draft.md` Chương 4 và 5.1–5.2, `architecture.md`, `deployment.md`, `status.md`, `schema.prisma` và mã
nguồn ngày 06/12/2026. Sơ đồ để dạng PlantUML như Chương 2. Phần nào bạn đã có sơ đồ đẹp hơn trong `archify/` thì
dùng sơ đồ đó.

Quy ước của mẫu: mục 4.3 dùng **wireframe** (thiết kế), không dùng ảnh chụp app; ảnh chụp app thật chỉ dùng ở 4.6.3.

---

Chương 3 đã trình bày các công nghệ được lựa chọn. Chương 4 trình bày cách các công nghệ đó được tổ chức thành một hệ
thống hoàn chỉnh. Mục 4.1 mô tả kiến trúc. Mục 4.2 và 4.3 trình bày thiết kế trải nghiệm học tập và thiết kế giao
diện, là phần đặc thù của một sản phẩm công nghệ giáo dục. Mục 4.4 và 4.5 trình bày thiết kế lớp và cơ sở dữ liệu.
Các mục 4.6 đến 4.9 trình bày kết quả xây dựng, kiểm thử, triển khai và đánh giá với người dùng.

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

`[Cần số liệu: phần này bạn tự thực hiện. Kịch bản đề xuất dưới đây.]`

**Mục tiêu.** Kiểm chứng sơ bộ hai câu hỏi: (1) người học có quay lại ôn nội dung đã chụp không; (2) người học có hiểu và
dùng được các luồng chính không.

**Người tham gia.** 5–8 sinh viên đang học ít nhất một môn có slide, dùng iPhone.

**Quy trình.** Tuần 0: buổi hướng dẫn 15 phút, người tham gia tự đi hết danh sách "Bắt đầu" (ghi thời gian). Tuần 1–2:
dùng tự nhiên trong các buổi học thật. Cuối tuần 2: phiếu khảo sát và phỏng vấn ngắn 10 phút.

**Chỉ số lấy từ ứng dụng** (không cần hỏi): số ảnh chụp, tỉ lệ ảnh có thẻ được duyệt, số ngày có ôn mỗi tuần, tỉ lệ nhớ,
số buổi gia sư.

**Câu hỏi phiếu.** Thang SUS 10 câu cho tính dễ dùng; 3–5 câu riêng về việc ôn lại ảnh chụp so với trước khi dùng ứng
dụng, và về mức tin tưởng vào thẻ AI.

**Cách trình bày kết quả.** Bảng chỉ số theo từng người tham gia, điểm SUS trung bình, và trích dẫn ý kiến tiêu biểu. Với
số người tham gia nhỏ, chỉ trình bày như một đánh giá sơ bộ, không suy rộng.

---

Chương này đã trình bày kiến trúc khách–chủ theo hướng local-first, thiết kế trải nghiệm học tập dựa trên cơ sở lý thuyết
ở Chương 1, thiết kế lớp và cơ sở dữ liệu, cùng kết quả xây dựng, kiểm thử và triển khai. Ba thiết kế nổi bật được nhắc
tới trong chương, gồm luồng gắn ảnh chụp với slide, gia sư AI trong khung sư phạm do máy chủ kiểm soát, và lịch ôn có
tính đến mức tự tin, sẽ được trình bày chi tiết như những đóng góp chính của đồ án trong Chương 5.
