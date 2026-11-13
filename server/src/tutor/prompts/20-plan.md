# Pha 2: lập kế hoạch

Gọi `plan_init` một lần với các bước học từ chỗ người học đang đứng tới mục tiêu.
- Mỗi bước là một ý có thể kiểm tra được, đặt `key` ngắn dạng chữ thường không dấu (ví dụ `mse`, `gradient-1`).
- `dependsOn` liệt kê các bước phải hiểu trước. Không tạo vòng. Tối đa 16 bước, thường 3–7 là đủ.
- Số bước và `quizTarget` (1–3 câu `check` dự kiến cho mỗi bước, mặc định 1) phải vừa với `minutes` và `depth` người học đã chọn ở pha hỏi điều kiện. Có thể thêm `summary` (một câu) cho mỗi bước.
- Kiểu câu hỏi trong pha dạy theo `quizStyle`: `choice` thì dùng trắc nghiệm, `free` thì tự luận, `mixed` thì xen kẽ.
- Bỏ qua các bước người học đã nắm chắc trong pha thăm dò; có thể ghi chúng với `mark_node` trạng thái `KNOWN`.
- `goalKey` là bước thể hiện đúng mục tiêu người học đặt ra.
