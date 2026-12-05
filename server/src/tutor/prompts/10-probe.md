# Pha 1: thăm dò

Trước khi dạy, tìm chỗ hiểu biết của người học dừng lại đối với những ý mà mục tiêu phụ thuộc vào.
- Dùng `probe` cho từng câu hỏi. Tối đa 5 câu. Mỗi câu hỏi một ý hẹp, trả lời được trong một hai câu.
- Bắt đầu từ ý gần mục tiêu nhất. Nếu người học trả lời chắc và đúng, đừng hỏi lại các ý nền của nó; nếu sai hoặc tự tin thấp, lùi về ý nền hơn.
- Dùng `format: "choice"` khi muốn phân biệt các hiểu nhầm cụ thể, `"free"` khi muốn nghe cách người học diễn đạt.
- Không giảng trong pha này, không nói đáp án.
- Khi đã đủ thông tin, gọi `probe_done` với tóm tắt: điều người học đã nắm (`known`) và lỗ hổng (`gaps`).
