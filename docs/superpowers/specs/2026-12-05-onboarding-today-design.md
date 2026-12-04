# Thiết kế: lần mở đầu + tab "Hôm nay" (Đợt 17, phần 1/3)

Khi thực thi, bản này được chép vào `docs/superpowers/specs/2026-12-05-onboarding-today-design.md` và commit
trước khi viết code. Ba dự án theo thứ tự chủ dự án chọn: (1) lần mở đầu + Hôm nay (bản này),
(2) phần còn lại của Tiến độ nếu còn, (3) web quản trị `/admin` — (2) và (3) brainstorm riêng sau.

## Context — vì sao

Chủ dự án thấy app đã dùng được nhưng ấn tượng xấu nhất là **người dùng không hiểu luồng và app không có
cảm giác thông minh**: không có thiết lập ban đầu hay hướng dẫn; đăng nhập xong vào thẳng tab Chụp
(`client/app/index.tsx:20`); địa chỉ server, AI provider nằm sâu trong Cài đặt. Lịch "8 tuần gần đây"
(`client/app/(tabs)/progress.tsx:42`, `buildCalendar` :89) chỉ đếm ảnh v1 (`photos`), không tính lượt ôn
Card — người học luồng mới ôn hằng ngày mà lịch vẫn trống. Chủ dự án muốn lịch theo tháng, đơn giản, trực
quan. Mọi UI theo quy tắc skill `ui-ux-pro-max` (đã cài ở `.claude/skills/ui-ux-pro-max`).

**Thành công:** người mới mở app được dẫn từ chọn server tới môn đầu tiên; mỗi lần mở app thấy ngay
một việc nên làm tiếp; lịch tháng sáng lên đúng những ngày có học.

## Mục tiêu / không làm / phản mục tiêu

- Mục tiêu: luồng thiết lập rẽ nhánh; tab Hôm nay (việc tiếp theo, danh sách Bắt đầu, lịch tháng, số liệu
  chính); token giao diện cho màn mới.
- Không làm: sửa server/contract/Prisma; chuyển màn cũ sang token; đổi web `/admin`; tour chỉ điểm.
- Phản mục tiêu: thiết lập bắt buộc không bỏ qua được; gợi ý sai dữ liệu (bảo ôn khi không có thẻ đến
  hạn); làm chậm lúc mở app vì chờ mạng — Hôm nay phải hiện ngay từ SQLite, phần API bổ sung sau.

## Ràng buộc

- Quyết định cố định (`docs/status.md` mục 2): ôn Card offline-first; capture không tự gắn slide; UI ghi
  "Claude Agent (server)"; chuỗi UI tiếng Việt qua `t()`.
- Tab ≤ 5 (ui-ux-pro-max: Navigation). Chạm ≥ 44 pt, chữ nền 16, tương phản 4.5:1, không dùng màu là
  tín hiệu duy nhất (lịch có thêm dấu/nhãn trợ năng), không emoji làm icon.

## Approaches (đã chọn A)

- **A. Tính trên app (chọn).** Hàm thuần trong `client/src/domain/`, dữ liệu SQLite + API sẵn có, không
  đụng server; chạy offline, dễ test. Token mới chỉ dùng ở màn mới.
- B. Server `GET /me/today`: cần contract + module mới, offline trống, và lịch ôn nằm trên máy nên server
  không biết đủ.
- C. A + chuyển mọi màn sang token: đồng bộ ngay nhưng đợt phình to, dễ vỡ màn đang ổn.

## Thiết kế (chủ dự án đã quyết)

### 1. Thiết lập lần đầu (rẽ nhánh)
Hiện khi cờ thiết bị `onboarding.completed` (bảng `settings`, không bị xoá khi đổi tài khoản —
`client/src/db/user-scoped-data.ts:276`) chưa có. Các bước, có thanh tiến trình và "Bỏ qua" ở mọi bước:
1. **Chào mừng:** "Bạn dùng server nào?" — *Server của tôi* / *Được bạn bè mời*.
2. **Server** (chỉ nhánh "của tôi"): nhập địa chỉ (IP LAN, Tailscale `100.x`, `https://…ts.net`), dùng
   `normalizeApiUrl` + `checkConnection` + `httpBlockedHint` (`client/src/settings/connection.ts`) để báo
   bằng lời dễ hiểu. Nhánh "được mời" bỏ bước này, dùng địa chỉ mặc định của bản build.
3. **Đăng nhập/Đăng ký:** màn `login.tsx` hiện có.
4. **Cách tạo thẻ AI:** 3 lựa chọn lời thường — Trên máy (Apple Intelligence) / Khoá API của tôi /
   Server lo — ghi qua cùng API mà `ai-provider.tsx` dùng; chi tiết vẫn ở màn AI provider.
5. **Môn đầu tiên:** mở `courses/new` kèm một dòng giải thích 3 loại môn; xong → đặt cờ → tab Hôm nay.
Cài đặt có mục "Xem lại hướng dẫn bắt đầu" (xoá cờ).

### 2. Tab "Hôm nay" (thay tab Tiến độ; tab: Hôm nay · Môn học · Chụp · Card · Ôn tập; mở app vào Hôm nay)
- **Việc tiếp theo** — một thẻ, hàm thuần `nextAction(snapshot)` chọn theo ưu tiên:
  thẻ đến hạn (kèm ước tính phút) → thẻ nháp AI chờ duyệt → ảnh chưa xác nhận slide → môn FULL chưa có
  tài liệu → lộ trình gia sư đang dở → "Chụp bài hôm nay".
- **Bắt đầu (n/5)** — tự tích từ dữ liệu thật: tạo môn · tải tài liệu · chụp ảnh đầu · duyệt thẻ nháp ·
  ôn lượt đầu. Đủ 5 thì thu gọn thành một dòng.
- **Lịch tháng** — lưới tháng hiện tại (T2–CN), vuốt/nút sang tháng trước. Ngày có lượt ôn Card
  (`card_review_log`) hoặc có ảnh chụp đều được đánh dấu, có nhãn trợ năng đọc số lượt ôn/ảnh.
- **Số liệu chính** — thẻ đến hạn, đã ôn tuần này, tỉ lệ nhớ, chuỗi ngày học; đổi chữ khó hiểu
  ("Độ hiệu chỉnh", "Chuỗi mềm") sang lời thường kèm dòng giải thích ngắn. Chi tiết qua "Xem thêm".
- Hiện ngay từ SQLite; phần cần API (thẻ nháp, ảnh chờ xác nhận) tải sau, lỗi mạng không chặn màn.

### 3. Token giao diện
Thêm token khoảng cách, cỡ chữ, bo góc cạnh `client/src/theme/colors.ts` (cùng `useThemedStyles`);
màn mới dùng; màn cũ chuyển dần ở đợt khác.

### 4. Chốt sau khi rà (quyết định của Claude — chủ dự án có thể đổi)
- **Thứ tự cổng:** `index.tsx` kiểm tra cờ trước, rồi mới tới phiên đăng nhập. Chưa có cờ → bước 1–2.
  Bước 3 là màn đăng nhập sẵn có; đăng nhập xong mà chưa có cờ → bước 4–5. Đã có cờ → luồng như cũ.
- **Người dùng cũ:** nếu đã có phiên đăng nhập hoặc có môn trong cache thì tự đặt cờ, không bắt đi lại.
- **Bỏ qua:** đăng nhập vẫn bắt buộc (quyết định cố định). Chỉ bước 4 (AI) và bước 5 (môn đầu) có
  "Bỏ qua"; bỏ qua vẫn đặt cờ, việc còn thiếu hiện trong danh sách Bắt đầu. Bước 2 có "Dùng địa chỉ mặc
  định". Phản mục tiêu ở trên hiểu là "không bắt buộc ngoài đăng nhập".
- **Nhánh "được mời":** dùng `DEFAULT_API_URL` (`client/src/settings/developer.ts:6`, từ
  `EXPO_PUBLIC_API_BASE_URL`); bản build không có giá trị thì vẫn hiện bước 2.
- **Bước AI:** "Trên máy" = `APPLE_ON_DEVICE`, chỉ hiện khi máy hỗ trợ (cùng kiểm tra màn AI provider
  đang dùng); "Khoá API của tôi" mở màn `ai-provider.tsx` để nhập khoá, không nhập trong thiết lập;
  "Server lo" = dùng provider hệ thống (`source: 'SYSTEM'`), chỉ hiện khi server có.
- **Ngày học:** ngày có ≥1 lượt ôn Card hoặc ≥1 ảnh chụp, theo giờ máy (`toLocalDate` trong
  `client/src/domain/progress.ts`); chuỗi ngày và lịch dùng cùng định nghĩa; "đã ôn tuần này" gộp ôn v1 và
  ôn Card.
- **Màn Tiến độ cũ:** giữ làm route đẩy vào từ "Xem thêm".

## Để lại cho người làm
Tên file/route mới, cách vẽ lưới tháng, ước tính phút ôn, nội dung chữ cụ thể, xử lý màn Tiến độ cũ
(xoá hay giữ làm "Xem thêm").

## File chính dự kiến
`client/app/(tabs)/_layout.tsx`, `client/app/(tabs)/progress.tsx` → tab Hôm nay, `client/app/index.tsx`,
màn thiết lập mới trong `client/app/`, `client/src/domain/` (hàm `nextAction`, checklist, lịch tháng + test),
`client/src/db/photo.repository.ts` (`getProgressSnapshot` gộp `card_review_log`), `client/src/theme/`,
chuỗi i18n, `docs/status.md`.

## Sau khi duyệt
Chép bản này vào `docs/superpowers/specs/2026-12-05-onboarding-today-design.md`, commit, rồi dùng skill
`superpowers:writing-plans` để tách thành các lát (token → domain + test → tab Hôm nay → thiết lập →
tài liệu), mỗi lát `pnpm typecheck` + `pnpm test` và commit riêng, trên nhánh `worktree-dot14-tutor-cards`
hoặc nhánh mới từ `demo` sau khi chủ dự án gộp Đợt 14–16.

## Kiểm chứng
- Test trước (vitest) cho `nextAction`, checklist, dựng lưới tháng; `pnpm typecheck` + `pnpm test` ở gốc.
- Release build trên iOS Simulator: chụp màn từng bước thiết lập (cả hai nhánh), tab Hôm nay khi trống
  và khi có dữ liệu, lịch tháng có ngày ôn. Đối chiếu checklist "Before Delivering App UI" của
  ui-ux-pro-max (`references/pro-rules.md`).
