# Đợt 9 — Sơ đồ lộ trình gia sư và trình quản lý DB (13/11/2026)

Đợt này làm hai việc độc lập:

1. **Gia sư dạy theo sơ đồ node**: sau pha thăm dò, gia sư hỏi lại điều kiện học mong muốn, dựng lộ trình dạng đồ thị, và câu hỏi ôn luyện phải phủ hết các node. App và `/admin` vẽ lộ trình thành sơ đồ thay cho danh sách phẳng.
2. **Trình quản lý DB trên `/admin`**: duyệt mọi bảng, sửa và xoá có kiểm soát.

Quyết định của chủ dự án (13/11): lộ trình vẫn theo từng phiên; sơ đồ có ở cả app và admin; Claude là bên hỏi điều kiện theo một khung gợi ý; trình DB cho duyệt + sửa/xoá có kiểm soát, không có SQL tự do.

Nền hiện có trên `v2-ai-test`: tool `plan_init` (DAG, `dependsOn`, `goalKey`), bảng `tutor_plan_nodes` với 5 trạng thái, `quiz` và `explain` gắn `nodeKey`. App đang bỏ `dependsOn` và hiện danh sách phẳng.

## 1. Pha hỏi điều kiện (PREFS)

Thứ tự pha mới: `PROBE → PREFS → PLAN → TEACH → DONE`.

| Tool | Chờ trả lời | Tham số |
|---|---|---|
| `ask_pref` | có | `topic`: `time` \| `depth` \| `goal` \| `quiz_style` \| `other`; `question` (≤500); `options` (2–5 mục, mỗi mục ≤300) |
| `prefs_done` | không | `summary` (≤1000); `minutes` (số nguyên 5–240, tuỳ chọn); `depth`: `overview` \| `standard` \| `deep`; `quizStyle`: `choice` \| `free` \| `mixed`; `notes` (≤500, tuỳ chọn) |

Quy tắc:

- `probe_done` chuyển sang `PREFS` (trước đây sang `PLAN`). `prefs_done` chuyển sang `PLAN`.
- Trong `PREFS` chỉ được gọi `ask_pref` và `prefs_done`. Ngoài `PREFS`, hai tool này bị từ chối.
- Tối đa 4 lần `ask_pref` mỗi phiên; lần thứ 5 bị từ chối kèm hướng dẫn gọi `prefs_done`.
- `ask_pref` luôn là trắc nghiệm. Người học vẫn có ô ghi thêm suy nghĩ như các câu hỏi khác; không hỏi mức tự tin.
- `prefs_done` lưu toàn bộ tham số vào `TutorSession.preferences` (JSON). `plan_init` bị từ chối nếu `preferences` còn rỗng.
- Prompt mới `15-prefs.md`: hỏi 2–4 câu theo khung (thời lượng buổi học, độ sâu, mục tiêu thi hay hiểu, kiểu câu hỏi), bỏ câu nào người học đã nói rõ khi nêu mục tiêu hoặc trong pha thăm dò.
- `20-plan.md` thêm: số node và `quizTarget` phải vừa với `minutes` và `depth`; kiểu câu hỏi trong pha dạy theo `quizStyle`.
- Phiên tạo trước khi nâng cấp tiếp tục chạy bình thường: migration gán `preferences = '{}'` cho mọi phiên hiện có nên chúng không bị `plan_init` từ chối; phiên mới tạo có `preferences = NULL` cho tới khi `prefs_done`.

## 2. Lộ trình và độ phủ câu hỏi

`plan_init` mở rộng, mỗi node:

- `key`, `title`, `dependsOn`: như cũ.
- `summary` (≤300, tuỳ chọn): một câu mô tả node, hiện khi chạm node.
- `quizTarget` (1–3, mặc định 1): số câu `check` dự kiến cho node.

`MAX_PLAN_NODES` tăng từ 12 lên 16.

`tutor_plan_nodes` thêm ba cột: `summary`, `quiz_target` (mặc định 1), `quiz_asked` (mặc định 0).

- Mỗi lần `quiz` loại `check` được chấp nhận, server tăng `quiz_asked` của node. Câu `predict` không tính.
- Không thêm cột "đạt": việc chấm vẫn là của Claude qua `mark_node`, và `CHECKED` là dấu đạt.
- `finish` thêm tham số `early` (boolean, mặc định `false`). Khi `early = false`, server từ chối nếu còn node có trạng thái khác `KNOWN` mà `quiz_asked = 0`, và trả về danh sách tên các node đó. Khi `early = true` (người học muốn dừng) thì luôn cho kết thúc.
- `30-teach.md` thêm: mỗi node cần đủ `quizTarget` câu `check` trước khi đánh dấu `CHECKED`; chỉ dùng `early: true` khi người học nói muốn dừng.

Sự kiện gửi xuống app không đổi dạng: `plan_init`, `quiz`, `mark_node`, `ask_pref`, `prefs_done` đi qua kênh tool-call hiện có. App tự đếm `quizAsked` từ các sự kiện `quiz` loại `check`.

`GET /v1/tutor/sessions/:id` trả thêm `preferences` và, trong mỗi node, `summary`, `quizTarget`, `quizAsked`, `dependsOn`.

## 3. Sơ đồ node trên app

**Bố cục** — hàm thuần `layoutPlan(nodes)` trong `client/src/domain/plan-layout.ts`:

- Đầu vào: `{ key, dependsOn }[]`. Đầu ra: `{ nodes: { key, layer, x, y }[], edges: { from, to }[], width, height }`.
- Tầng của node = độ dài đường phụ thuộc dài nhất tới nó (node không phụ thuộc gì ở tầng 0). Trong mỗi tầng, sắp theo trung bình vị trí của các node cha (barycenter), hai lượt xuống và lên.
- Kích thước hộp và khoảng cách là hằng số; toạ độ tính theo đơn vị điểm.
- `dependsOn` trỏ tới key không tồn tại thì bỏ qua cạnh đó. Đồ thị có vòng (không xảy ra vì server đã chặn) thì trả mọi node về tầng 0 thay vì lặp vô hạn.

**Hiển thị** — `client/src/features/tutor/PlanGraph.tsx`, dùng `react-native-svg`:

- Hộp node bo góc, tiêu đề tối đa 2 dòng. Màu viền/nền theo trạng thái: `UNKNOWN` trung tính, `SHAKY` cảnh báo, `KNOWN`/`TAUGHT`/`CHECKED` thành công (ba mức đậm dần). Node đang dạy (node của `explain`/`quiz` gần nhất) có viền sáng nổi bật.
- Cạnh là đường cong Bézier có mũi tên, đi từ đáy node cha tới đỉnh node con.
- Kéo để di chuyển bằng hai `ScrollView` lồng nhau (ngang + dọc). Ba nút góc dưới phải: thu nhỏ, vừa khung, phóng to (các mức 0.5 – 1.5). Không dùng cử chỉ chụm ngón để tránh thêm dependency.
- Chạm node mở thẻ dưới sơ đồ: tiêu đề, `summary`, nhãn trạng thái, "Đã hỏi a/b câu", ghi chú của gia sư nếu có.
- Sơ đồ nằm trong màn `tutor/[sessionId]`, thay khối danh sách hiện tại, thu gọn/mở rộng được. Mặc định mở khi vừa có lộ trình.

**Reducer** (`client/src/domain/tutor.ts`): node giữ thêm `dependsOn`, `summary`, `quizTarget`, `quizAsked`; trạng thái thêm `activeNodeKey` và `preferences`; `ask_pref` tạo câu hỏi loại mới `pref` với nhãn "Điều kiện học", không hiện thang tự tin.

`react-native-svg` là dependency native mới: cần build lại app và đóng gói lại IPA.

## 4. Trình quản lý DB trên `/admin`

**API** — controller mới `server/src/admin/db/`, đường dẫn `admin/db`, sau `AccessTokenGuard` + `AdminGuard`:

| Method | Đường dẫn | Việc |
|---|---|---|
| GET | `/admin/db/models` | Danh sách bảng: tên, số dòng, quyền (`readOnly`, `deletable`), danh sách cột (tên, kiểu, `editable`, `masked`) |
| GET | `/admin/db/:model` | Duyệt: `page` (từ 1), `size` (≤100, mặc định 25), `sort` (tên cột), `dir`, `q` (lọc) |
| GET | `/admin/db/:model/:id` | Một bản ghi |
| PATCH | `/admin/db/:model/:id` | Sửa các cột được phép |
| DELETE | `/admin/db/:model/:id` | Xoá một bản ghi |

- Danh mục bảng và cột lấy từ Prisma DMMF. `:model` phải khớp tên model trong danh mục, không thì 404. Không có đường nào nhận SQL.
- `q` lọc "chứa, không phân biệt hoa thường" trên các cột chuỗi không bị che; nếu `q` là UUID hoặc số thì khớp thêm cột khoá chính và các cột khoá ngoại.
- Cột quan hệ không trả về. `BigInt` và `Decimal` trả dạng chuỗi, `DateTime` dạng ISO, `Json` giữ nguyên, `Bytes` luôn bị che.
- Cột bị che trả `"•••"` và không bao giờ sửa được.
- `PATCH` chỉ nhận cột `editable`; cột lạ hoặc sai kiểu trả 400. Kiểu được ép theo DMMF (boolean, số, chuỗi, ngày ISO, enum, `null` nếu cột cho phép).
- `DELETE` dựa vào `onDelete` sẵn có của schema. Trước khi xoá, `GET /admin/db/:model/:id` trả kèm `cascade`: số bản ghi con trực tiếp theo từng quan hệ, để web hiện cảnh báo.
- Mỗi lần `PATCH`/`DELETE` ghi `AuditLog`: `action` = `DB_ROW_UPDATED` / `DB_ROW_DELETED`, `resourceType` = tên model, `resourceId`, `metadata` = cột thay đổi với giá trị trước và sau (cột che không ghi giá trị).
- Giới hạn tần suất: ghi 30 lần/phút.

**Chính sách** — một bảng viết tay trong `db-policy.ts`; model không có trong bảng thì mặc định chỉ đọc:

| Model | Sửa được | Xoá | Cột che |
|---|---|---|---|
| User | `displayName`, `tutorOptIn`, `deletedAt` | không | `passwordHash` |
| ServerSetting | `tutorForMembers`, `courseSharing` | không | |
| Course, Week, Deck, Slide, Capture, Card | các cột văn bản, cờ boolean, enum, ngày lưu trữ; không sửa khoá và đường dẫn tệp | có | |
| CardReview, ProcessingJob | không | có | |
| TutorSession | không | có (chỉ khi phiên đã kết thúc, `endedAt` có giá trị) | |
| TutorPlanNode, TutorEvent | không | không | |
| Session | không | có (thu hồi phiên đăng nhập) | `tokenHash` |
| UserAiProvider | không | có | `keyCiphertext`, `keyIv`, và mọi cột `Bytes` khác |
| IdempotencyRecord | không | có | `fingerprint`, `response` |
| AuditLog | không | không | |

Danh sách cột sửa được cụ thể của nhóm nội dung do agent chốt khi đọc schema, theo đúng nguyên tắc ở dòng trên, và liệt kê trong báo cáo.

Admin không xoá được tài khoản; gán `deletedAt` là cách vô hiệu hoá. Admin không xoá được bản ghi `Session` của chính mình.

**Web** — tab mới "Dữ liệu", mã ở `server/src/admin/web/assets/db.js` (tách khỏi `app.js`):

- Cột trái: danh sách bảng kèm số dòng. Phần chính: ô lọc, bảng dữ liệu phân trang, bấm tiêu đề cột để sắp xếp.
- Bấm một dòng mở chi tiết: mọi cột; cột sửa được là ô nhập theo kiểu (checkbox, số, văn bản, chọn enum, ngày); nút Lưu chỉ gửi cột đã đổi.
- Xoá: hộp xác nhận hiện số bản ghi con sẽ mất theo, phải gõ lại tên bảng mới bấm được.
- Giá trị dài bị cắt trong bảng, xem đủ trong chi tiết. JSON hiện dạng thụt dòng.

## 5. Sơ đồ trong `/admin`

- `GET /admin/tutor/sessions/:id`: thông tin phiên, `preferences`, danh sách node (đủ cột) và `layout` do server tính.
- Server có bản `layoutPlan` riêng tại `server/src/tutor/plan-layout.ts`, cùng thuật toán và cùng bộ test mẫu với bản của app. Hai bản tách vì client và server không có package dùng chung.
- Tab "Phiên gia sư": bấm một phiên mở trang chi tiết với sơ đồ SVG chỉ đọc (cùng màu trạng thái, kéo và zoom bằng chuột), bảng điều kiện học, và số câu đã hỏi theo node.

## 6. Kiểm thử

- Server: test đơn vị cho `nextPhase` (pha PREFS), `validatePlan` (16 node), bộ đếm `quiz_asked`, chặn `finish`, `layoutPlan`; test service cho cả luồng PROBE→PREFS→PLAN; test `admin/db` cho che cột, từ chối cột không được sửa, 404 với model lạ, ghi audit, đếm cascade.
- App: test `layoutPlan` và reducer (giữ `dependsOn`, đếm `quizAsked`, câu hỏi `pref`, `activeNodeKey`).
- Mốc hiện tại phải giữ: server 267 test, client 111 test.
- Sau khi gộp: chạy app trên simulator qua một buổi học đủ các pha; mở `/admin` trên trình duyệt để thử tab Dữ liệu và sơ đồ phiên.

## 7. Các đợt việc và phân agent

Nhánh `dot9-tutor-roadmap`, tách từ `v2-ai-test`. Mỗi agent làm trong worktree riêng, một commit, không push.

| Đợt | Agent | Phạm vi | Mục spec | Model |
|---|---|---|---|---|
| 1 | A1 | `server/src/tutor/**`, `server/prisma/**` | 1, 2, và `plan-layout.ts` của mục 5 | Sonnet |
| 1 | A2 | `server/src/admin/db/**`, đăng ký trong `admin.module.ts` | 4 (API + chính sách) | Sonnet |
| 1 | A3 | `client/**` | 3 | Sonnet |
| 2 | A4 | `server/src/admin/web/**`, endpoint chi tiết phiên trong `admin-console.*` | 4 (web), 5 | Sonnet |
| 3 | A5 | `docs/**`, `contracts/openapi.yaml`, chuỗi i18n | toàn bộ | Haiku |

Đợt 1 chạy song song: ba agent không sửa chung file, và hợp đồng dữ liệu đã cố định ở mục 1–4. Đợt 2 chạy sau khi gộp đợt 1 để thử với API thật.

Tiết kiệm context: mỗi agent chỉ nhận mục spec của mình và danh sách file; tìm bằng grep rồi đọc đúng đoạn cần; báo cáo tối đa 150 từ gồm file đã đổi, kết quả test, điểm lệch spec. Phiên chính gộp nhánh, chạy lại toàn bộ test và review một lượt.

## 8. Ngoài phạm vi

- Lộ trình bền vững qua nhiều phiên, gắn flashcard vào node.
- Người học tự sửa node trên sơ đồ.
- SQL tự do, tạo bản ghi mới từ `/admin`, sửa hàng loạt, xuất/nhập dữ liệu.
- Cử chỉ chụm ngón để zoom trên app.

## 9. Giả định cần duyệt lại

1. Trần 16 node cho một phiên.
2. `finish` bị chặn khi còn node chưa có câu kiểm tra; người học muốn dừng thì dùng `early`.
3. Admin không xoá được User, chỉ vô hiệu hoá bằng `deletedAt`.
4. `TutorPlanNode`, `TutorEvent`, `AuditLog` chỉ đọc trong trình DB.
5. Phiên gia sư cũ đang chạy không bị buộc qua pha PREFS.
6. Zoom trên app bằng nút, không bằng cử chỉ.
