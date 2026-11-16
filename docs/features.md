# StudySnap — chức năng chính

Cập nhật: **13/11/2026**, theo code ở nhánh `dot10-tutor-runtimes`. Mô tả kỹ thuật chi tiết: `docs/architecture.md` ở nhánh đó. "Chờ UAT" nghĩa là có code và test tự động nhưng chưa thử trên iPhone thật hoặc dịch vụ thật.

StudySnap là app học tập iPhone-first: người học tạo môn, đưa slide bài giảng và ảnh ghi chú vào, AI sinh thẻ ôn tập, và một gia sư AI dạy theo lộ trình. Server do chủ host tự dựng; mọi người dùng đăng nhập vào server đó.

## Học liệu

- **Môn học / tuần**, ba loại chọn lúc tạo, không đổi được sau đó: *Đầy đủ* (chia tuần, slide, ảnh, thẻ, gia sư), *Ảnh chụp phụ trợ* (chỉ ảnh), *Gia sư tự do* (chỉ học với gia sư). Tạo môn ở màn riêng.
- **Slide**: tải PDF/PPTX, server tách trang thành slide có ảnh thu nhỏ và chữ. Chờ UAT.
- **Ảnh chụp**: luôn gắn với một môn; OCR bằng Apple Vision ngay trên máy (ảnh không rời máy), chọn slide tương ứng hoặc "không có". Chờ UAT.

## Thẻ và ôn tập

- **Thẻ AI nháp** sinh từ slide/ảnh, người học duyệt trước khi ôn. Provider: Anthropic, OpenAI, OpenAI-compatible, Gemini, DeepSeek (key riêng, mã hoá) hoặc Apple Intelligence trên máy. Chờ thử key thật.
- **Ôn thẻ** offline-first, lịch 1/3/7/14 ngày, đồng bộ khi có mạng. Chờ UAT.

## Gia sư AI

- Chạy trên server bằng CLI của chủ host: **Claude** hoặc **Codex**; host chọn một runtime mặc định trong `/admin`.
- Quy trình mỗi buổi: thăm dò kiến thức → hỏi điều kiện học (thời lượng, độ sâu, kiểu câu hỏi) → lập **lộ trình dạng sơ đồ node** → dạy và kiểm tra từng node → tổng kết.
- Lộ trình xem được trong khung chat, trên thẻ gia sư của tuần, ở màn môn học và ở màn toàn màn hình.
- Quyền hai tầng: host mở cho thành viên, mỗi thành viên tự bật.

## Chia sẻ

- Mỗi môn có công tắc "chia sẻ với thành viên trong server" (tài liệu và thẻ đã duyệt, chỉ đọc). Host có công tắc tổng. Nhóm, mã mời và chia sẻ ảnh của v1 đã bỏ.

## Quản trị (`/admin`, chỉ email trong `ADMIN_EMAILS`)

- **Tổng quan**, **Gia sư AI** (đăng nhập từng runtime, đặt mặc định, mở cho thành viên), **Phiên gia sư** (xem lại phiên kèm sơ đồ lộ trình), **Dữ liệu** (duyệt, sửa, xoá bản ghi theo chính sách, cột nhạy cảm bị che, mọi thay đổi ghi audit).
- Trang `/status` cho tình trạng server.

## Khác

- Widget iPhone (Small/Medium), nhắc ôn, i18n Việt/Anh, Dev mode đổi URL API.
- Dựng server: `scripts/setup-server.sh` (Docker Compose, PostgreSQL, Redis, MinIO, Caddy HTTPS), sao lưu/khôi phục bằng `deploy/backup.sh` và `deploy/restore.sh`.
