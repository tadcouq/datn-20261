# StudySnap — tiến độ

Cập nhật: **13/11/2026**. File này là bản tóm tắt cho chủ dự án tự cập nhật. Bản chi tiết (kiến trúc, cách chạy, triển khai, lịch sử, giả định) nằm ở nhánh làm việc mới nhất, thư mục `docs/` của worktree `.claude/worktrees/dot9-tutor-roadmap` (`status.md`, `architecture.md`, `development.md`, `deployment.md`).

## Code ở đâu

- Nhánh mới nhất: `dot10-tutor-runtimes`, xếp chồng `v2-ai-test` → `dot9-tutor-roadmap` → `dot10-tutor-runtimes`. Hai nhánh cuối **chưa push**: `git push -u origin dot9-tutor-roadmap dot10-tutor-runtimes`.
- Nhánh `v2` dừng ở trước Đợt 7, chưa có gia sư AI và các đợt sau.
- Test tự động: server 328, client 126, đều pass.

## Tiến độ theo đợt

| Đợt | Ngày | Nội dung chính | Trạng thái |
|---|---|---|---|
| v1 | đến 23/10 | Photo-first: chụp ảnh, ôn ảnh 1/3/7/14, widget, nhóm/chia sẻ | Thay bằng v2; ảnh cũ xem chỉ đọc |
| 0–2 | 30–31/10 | Course/Week, Deck PDF/PPTX, Slide, Capture + Vision OCR, xác nhận slide, `/status`, script dựng server | Có code + test, chờ UAT thiết bị |
| 3 | 01/11 | Card AI nháp, BYOK (Anthropic, OpenAI, OpenAI-compatible, Gemini), Draft inbox | Chờ thử key thật |
| 4 | 01/11 | Ôn Card offline-first | Chờ UAT offline → online |
| 5–6 | 01–03/11 | Apple Intelligence on-device + PCC, DeepSeek | PCC chờ entitlement Apple |
| 7 | 08–09/11 | Gia sư AI qua Claude CLI trên server, trang `/admin` | Đã chạy buổi học thật với Claude |
| 8 | 12–13/11 | Quyền gia sư hai tầng, 3 loại môn, ảnh luôn gắn môn, bỏ nhóm → chia sẻ môn trong server | Có code + test, smoke API |
| 9 | 13/11 | Pha hỏi điều kiện học, lộ trình sơ đồ node, trình quản lý DB trong `/admin` | Đã chạy Docker + simulator |
| 10 | 13/11 | Runtime gia sư Codex, runtime mặc định của server, lộ trình ở màn tuần/môn/toàn màn hình, màn tạo môn riêng, nút "Quay lại" | Đã chạy Docker + simulator; Codex chưa đăng nhập |

## Việc còn mở

1. Đăng nhập Codex trong `/admin` (tab "Gia sư AI"), đặt làm mặc định, chạy thử một buổi học.
2. Mở `/admin` trên trình duyệt: tab Gia sư AI, Dữ liệu, sơ đồ trong chi tiết phiên.
3. Xem sơ đồ thu nhỏ trên thẻ gia sư của tuần (môn "Kiểm thử MVP", Tuần 1).
4. Duyệt các giả định thiết kế còn chờ của Đợt 8, 9, 10 (danh sách ở `status.md` bản chi tiết).
5. Thêm cấu hình Codex vào `deploy/docker-compose.production.yml` nếu dùng Codex trên production.
6. UAT trên iPhone thật: camera, OCR, offline, ôn Card, thử key thật của các provider.
7. IPA ký personal team không dựng lại được (Push + App Group); chỉ bản unsigned là mới.
8. Antigravity (`agy`) chưa dùng được; thử lại khi có bản ≥ 1.5.8.
