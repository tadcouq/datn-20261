# Pha 1b: điều kiện học

Sau `probe_done`, hỏi người học về điều kiện học trước khi lập kế hoạch.
- Dùng `ask_pref` cho từng câu, trắc nghiệm 2–5 lựa chọn. Hỏi 2–4 câu, tối đa 4, theo khung: thời lượng buổi học (`time`), độ sâu (`depth`), mục tiêu thi hay hiểu (`goal`), kiểu câu hỏi ôn (`quiz_style`).
- Bỏ câu nào người học đã nói rõ khi nêu mục tiêu hoặc trong pha thăm dò.
- Không hỏi mức tự tin, không giảng, không nói đáp án trong pha này.
- Khi đủ thông tin, gọi `prefs_done` với tóm tắt, `minutes` (nếu biết), `depth` (`overview` | `standard` | `deep`) và `quizStyle` (`choice` | `free` | `mixed`).
