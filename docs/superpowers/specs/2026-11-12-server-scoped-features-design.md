# Đợt 8 — Tính năng theo phạm vi server (12/11/2026)

Mọi người dùng StudySnap đều đăng nhập vào một server do chủ host dựng. Đợt này dựa trên điều đó để thay đổi bốn việc:

1. **Gia sư Claude**: chủ host thiết lập và mở cho thành viên; mỗi thành viên tự chọn bật.
2. **Ảnh chụp** luôn gắn với một môn học đã tạo; bỏ luồng chụp tự do.
3. **Loại môn học** chọn lúc tạo: gia sư tự do, ảnh chụp phụ trợ, hoặc đầy đủ như kiến trúc ban đầu.
4. **Chia sẻ**: bỏ nhóm + mã mời; thay bằng công tắc "chia sẻ với thành viên trong server" trên từng môn học.

Các giả định tôi tự chọn được ghi ở mục cuối để chủ dự án duyệt lại.

## 1. Gia sư Claude: host mở, thành viên tự bật

Chi tiết đầy đủ ở `docs/superpowers/plans/2026-11-10-tutor-member-access.md`. Tóm tắt:

- Bảng `server_settings` (một dòng, id = 1) có `tutorForMembers` (mặc định tắt). Công tắc nằm ở tab Claude Agent của `/admin`, đổi có ghi audit log.
- `User.tutorOptIn` (mặc định tắt). Người dùng bật trong Cài đặt của app qua `PUT /v1/me/tutor`.
- Tạo buổi gia sư cần: (admin hoặc host đã mở) **và** người dùng đã bật. Buổi đang dở vẫn xem, trả lời và kết thúc được sau khi host tắt.
- Không giới hạn mức dùng. Không chặn theo cách xác thực: khi host mở cho thành viên mà server đang dùng đăng nhập gói Claude thay vì `ANTHROPIC_API_KEY`, `/admin` chỉ hiện cảnh báo về điều khoản của Anthropic.

## 2. Loại môn học

Thêm enum `CourseMode` và cột `Course.mode` (mặc định `FULL`, mọi môn hiện có thành `FULL`).

| Mode | Tên trong app | Có gì |
|---|---|---|
| `TUTOR_FREE` | Gia sư tự do | Chỉ buổi gia sư theo mục tiêu người học tự gõ. Không tài liệu, không ảnh, không thẻ. |
| `PHOTO_NOTES` | Ảnh chụp phụ trợ | Ảnh chụp ghi chú/bảng + OCR, thẻ AI từ OCR, gia sư dựa trên ảnh. Không tuần, không slide. |
| `FULL` | Đầy đủ | Như hiện tại: tuần, deck/slide, ảnh khớp slide, thẻ, gia sư theo tuần. |

Quy tắc:

- Mode chọn lúc tạo và **không đổi được** sau đó.
- `Capture`, `Card`, `Deck`, `TutorSession` giữ nguyên `weekId` bắt buộc. Môn `TUTOR_FREE` và `PHOTO_NOTES` có đúng **một tuần ẩn** (index 1, tiêu đề `Chung`), nên không phải đổi khoá ngoại hay API theo tuần. App không hiện thanh chọn tuần cho hai mode này.
- `POST /courses`: thêm `mode` (không gửi thì là `FULL`). Với mode khác `FULL`, `totalWeeks` bị bỏ qua và `startDate` không bắt buộc (mặc định hôm nay).
- Server từ chối thao tác không hợp mode bằng 409 `COURSE_MODE_UNSUPPORTED`:
  - upload deck vào môn không phải `FULL`;
  - tạo capture trong môn `TUTOR_FREE`.
- `CourseSummary` trả thêm `mode`. App lưu `mode` trong `course_cache` (migration SQLite v10).

Gia sư theo mode (`tutor.service.ts`, `context-pack.ts`, prompt):

- `FULL`: như cũ (slide của deck READY + ảnh `CONFIRMED`); tuần trống vẫn báo `TUTOR_WEEK_EMPTY`.
- `PHOTO_NOTES`: ngữ cảnh là mọi ảnh có OCR của môn (trạng thái `NONE` hoặc `CONFIRMED`); chưa có ảnh nào thì `TUTOR_WEEK_EMPTY`.
- `TUTOR_FREE`: cho phép ngữ cảnh rỗng. Prompt nói rõ không có tài liệu nguồn, gia sư dạy theo mục tiêu và không trích dẫn slide/ảnh.

Màn môn học (`client/app/courses/[courseId].tsx`):

- `FULL`: không đổi.
- `PHOTO_NOTES`: nút chụp, danh sách ảnh, thẻ Gia sư AI. Ẩn tuần và tài liệu.
- `TUTOR_FREE`: chỉ thẻ Gia sư AI và các buổi đã học.

Form tạo môn (`client/app/(tabs)/courses.tsx`): thêm bộ chọn 3 loại; ẩn ô ngày bắt đầu và số tuần khi không phải `FULL`.

## 3. Ảnh chụp luôn gắn với môn học

Hiện tab Chụp là luồng Photo v1 cũ: lưu ảnh cục bộ vào bảng `photos` với tên môn gõ tay, không lên server. Thay đổi:

- Tab Chụp chỉ còn luồng capture v2 (`/captures/new`): phải chọn một môn `FULL` hoặc `PHOTO_NOTES` đã tạo; môn `FULL` chọn thêm tuần (mặc định tuần hiện tại). App nhớ môn/tuần dùng gần nhất.
- Chưa có môn nào phù hợp: tab Chụp hiện lời mời tạo môn học, không mở camera.
- Bỏ ô tên môn gõ tay và `save-capture.ts`; không tạo dòng `photos` mới. Ảnh cũ vẫn xem được ở Cài đặt → "Thư viện ảnh cũ" (chỉ đọc, bỏ nút chia sẻ).
- Capture trong môn `PHOTO_NOTES`: server đặt `matchStatus = NONE` ngay lúc tạo và gọi sinh thẻ luôn (như sau khi xác nhận). App bỏ bước chọn slide, mở thẳng màn chi tiết ảnh.
- Capture trong môn `FULL`: không đổi (gợi ý slide → xác nhận → thẻ).

## 4. Chia sẻ trong server thay cho nhóm

**Gỡ bỏ** (thứ duy nhất nhóm chia sẻ được là ảnh Photo v1):

- Server: module `groups`, `shares`; báo cáo vi phạm ở `admin` (`/admin/reports*`, tab Báo cáo của trang `/admin`); model `Group`, `GroupMember`, `Invite`, `Share`, `Report` cùng enum; biến `MAX_GROUP_MEMBERS`, `INVITE_TTL_HOURS`; phần seed nhóm; nhánh xoá nhóm/share trong `AuthService.deleteAccount`.
- Migration xoá các bảng trên. Object S3 dưới `groups/` được dọn bằng một lệnh riêng chạy trước migration (`pnpm --filter server run cleanup:group-shares`), ghi trong `docs/deployment.md`.
- App: tab Nhóm, `app/groups/[groupId].tsx`, `api/groups.ts`, `api/shares.ts`, `features/group-screen.*`, `queue/upload-queue.ts`, `queue/delete-queue.ts`, cờ `EXPO_PUBLIC_ENABLE_SOCIAL`; migration SQLite v10 xoá `upload_jobs`, `shared_copies`, `remote_delete_jobs`.
- **Đăng xuất và xoá tài khoản** đang nằm trong tab Nhóm phải chuyển sang Cài đặt trước khi xoá tab.
- OpenAPI: bỏ path/schema/tag Groups, Shares, admin reports; nâng version lên 0.3.0.

**Thêm** chia sẻ môn học với mọi thành viên của server:

- `Course.sharedWithServer` (mặc định tắt). Chủ môn bật/tắt bằng `PATCH /courses/:courseId`. Môn `TUTOR_FREE` không có gì để chia sẻ nên không có công tắc.
- `server_settings.courseSharing` (mặc định bật): host tắt được toàn bộ việc chia sẻ trong `/admin`. Khi tắt, danh sách chia sẻ rỗng; cài đặt của từng môn được giữ nguyên.
- Thành viên khác **chỉ đọc**:
  - `GET /shared/courses`: môn được chia sẻ của người khác (tên môn, mode, tên hiển thị của chủ môn);
  - `GET /shared/courses/:courseId`: các tuần;
  - `GET /shared/weeks/:weekId/decks` và slide: tài liệu + thumbnail;
  - `GET /shared/weeks/:weekId/cards`: thẻ đã `ACCEPTED` của chủ môn.
- Không chia sẻ: ảnh chụp, OCR, buổi gia sư, lịch ôn. Chưa có sao chép môn/thẻ về tài khoản mình.
- App: tab Môn học thêm mục "Từ thành viên trong server"; màn xem môn chỉ đọc. Màn môn học của chủ môn có công tắc "Chia sẻ với thành viên trong server".
- Không còn báo cáo vi phạm; host xử lý bằng công tắc tổng.

## 5. Các đợt việc và phân agent

Làm tuần tự vì các đợt cùng sửa `schema.prisma`, `openapi.yaml`, `en.json` và migration SQLite v10. Mỗi đợt một commit trên `v2-ai-test`, kèm test, `pnpm test` và `pnpm typecheck` phải sạch.

| Đợt | Việc | Model | Lý do |
|---|---|---|---|
| 8.1 | Quyền gia sư hai tầng (mục 1) | Sonnet | Đã có plan chi tiết, thay đổi cục bộ |
| 8.2 | Gỡ nhóm/share/report, chuyển đăng xuất + xoá tài khoản sang Cài đặt | Opus | Xoá dữ liệu, đụng xoá tài khoản và migration |
| 8.3 | Loại môn học + ảnh chụp gắn môn (mục 2, 3) | Opus | Xuyên server, app, gia sư; nhiều ràng buộc |
| 8.4 | Chia sẻ môn học trong server (mục 4, phần thêm) | Sonnet | API chỉ đọc theo mẫu có sẵn |
| 8.5 | Rà docs, README, chuỗi i18n còn sót | Haiku | Việc cơ học |

Sau cùng: build Docker local, chạy migration, thử trên simulator (tạo 3 loại môn, chụp trong môn `PHOTO_NOTES`, bật chia sẻ rồi xem bằng tài khoản thứ hai, bật gia sư bằng tài khoản thường).

## 6. Giả định cần duyệt lại

1. "Chia sẻ với thành viên trong server" áp cho **môn học** (tài liệu + thẻ đã duyệt, chỉ đọc), không phải ảnh lẻ như nhóm cũ.
2. Ảnh chụp và OCR không được chia sẻ vì là ghi chú cá nhân.
3. Môn không phải `FULL` dùng một tuần ẩn thay vì bỏ khái niệm tuần khỏi schema.
4. Mode không đổi được sau khi tạo.
5. Ảnh Photo v1 cũ giữ lại ở chế độ chỉ đọc, không chuyển thành capture v2.
6. Bỏ hẳn báo cáo vi phạm; host chỉ có công tắc tổng.
7. Thêm công tắc tổng `courseSharing` của host dù yêu cầu gốc chỉ nêu lựa chọn của thành viên.
