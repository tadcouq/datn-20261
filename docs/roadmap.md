# StudySnap — lộ trình cốt lõi cho người học (Đợt 13–15)

Ghi ngày **25/11/2026**, rà từ `demo` commit `6302f7d`. Liên quan: [hiện trạng](status.md), [kiến trúc](architecture.md).

**Trạng thái (29/11/2026): cả ba đợt có code và test.** Đợt 13 đã gộp vào `demo`; Đợt 14 và 15 ở nhánh `worktree-dot14-tutor-cards`. Lựa chọn của chủ dự án, phần đã chạy thật và phần chưa kiểm chứng ở [hiện trạng](status.md). Các vấn đề dưới đây tìm được bằng **đọc mã, chưa tái hiện trên app**, nên đối chiếu lại với code trước khi làm. "Hướng gợi ý" chưa phải quyết định.

**Nhận định.** Phần nạp liệu và gia sư đã dày; vòng nhớ lại (ôn → biết chỗ yếu → học lại) còn hở. Khép vòng này trước khi thêm tính năng AI.

**Cách bắt đầu mỗi đợt.** Đối chiếu với code → brainstorm (trả lời các câu hỏi mở) → design doc ở `docs/superpowers/specs/` → chủ dự án duyệt → kế hoạch → code theo [agent-rules](agent-rules.md).

**Thứ tự 13 → 14 → 15.** Đợt 14 làm tăng số thẻ, nên các lỗi của Đợt 13 phải sửa trước. Đợt 15 đổi lịch ôn, nên cần có dữ liệu ôn thật.

## Đợt 13 — Khép vòng ôn (có code 29/11)

Đã chọn: bỏ thẻ đã duyệt là `REJECTED`; tiến độ lưu trên máy (`card_review_log`); hỏi lại thẻ "Quên" chỉ để luyện, không ghi.

| # | Vấn đề | Bằng chứng | Hướng gợi ý | Xong khi |
|---|---|---|---|---|
| 1 | Tab Tiến độ và widget không tính Card. Cả hai chỉ đọc dữ liệu Photo v1, mà client không còn chỗ ghi ảnh mới vào `photos`, nên người học mới luôn thấy 0. Lượt ôn Card bị xoá khỏi outbox sau khi đồng bộ, nên máy không còn lịch sử để tính. `recordCardReview` cũng không làm mới widget. | `client/src/db/photo.repository.ts` (`getProgressSnapshot`), `client/src/widgets/review-snapshot.repository.ts`, `client/src/queue/card-review-sync.ts` (`pushAndRefresh`, `recordCardReview`) | Giữ lịch sử ôn Card trên máy (chạy offline), hoặc lấy từ `CardReview` ở server; gộp với Photo v1. | Ôn một Card thì số đến hạn, số lượt tuần, tỉ lệ nhớ, chuỗi ngày và widget đổi theo, kể cả sau khi đồng bộ. |
| 2 | Có hơn 10 thẻ đến hạn thì ôn xong 10 thẻ app báo "Đã xử lý hết hôm nay"; phải rời tab rồi quay lại. | `client/app/(tabs)/review.tsx` (`SESSION_SIZE`, `answer`) | Giữ 10 thẻ mỗi phiên (D-08); hết phiên thì đếm lại, còn thẻ thì mời ôn tiếp. | Với 12 thẻ đến hạn: sau thẻ 10 thấy "còn 2 thẻ", chỉ báo hết khi thật sự hết. |
| 3 | Card `ACCEPTED` không có màn xem, sửa, bỏ. `PATCH /cards/{id}` cho sửa chữ nhưng từ chối `REJECT` thẻ đã duyệt, nên thẻ sai lặp mãi. | `client/app/(tabs)/cards.tsx` (chỉ tải `DRAFT`), `server/src/cards/cards.service.ts` (`update`) | Danh sách thẻ theo môn/tuần; sửa và bỏ được cả khi đang ôn. | Sửa hoặc bỏ một thẻ đã duyệt, thẻ trên máy đổi theo sau khi đồng bộ; có test server. |
| 4 | Quá 500 thẻ thì thẻ tạo cũ nhất rơi khỏi lịch ôn trên máy mà không báo, vì cache bị xoá rồi ghi lại bằng kết quả bị cắt. | `server/src/cards/cards.service.ts` (`list`, `take: 500`), `client/src/queue/card-review-sync.ts` (`refreshCardCache`) | Phân trang và chỉ thay cache khi đã tải đủ. | 501 thẻ `ACCEPTED` thì máy có đủ 501; tải dở không làm mất cache cũ. |
| 5 | Lúc ôn chỉ có câu trích, không xem được slide nguồn. Thumbnail ở màn môn học và môn được chia sẻ không chạm mở được. | `client/src/domain/card-review.ts` (`CachedCard` không có `slideId`), `client/app/courses/[courseId].tsx`, `client/app/shared/[courseId].tsx` | Giữ `slideId` trong cache, "Xem slide" sau khi lật; trình xem slide dùng chung. Khi offline báo rõ là chưa xem được. | Từ thẻ đã lật mở đúng slide nguồn; chạm thumbnail mở ảnh lớn. |
| 6 | Thẻ "Quên" hẹn lại theo khoảng đầu tiên (mặc định 1 ngày), không được hỏi lại trong phiên. | `client/src/domain/review.ts` (`nextReview`), `client/app/(tabs)/review.tsx` | Đưa thẻ "Quên" về cuối phiên để luyện lại. | Thẻ vừa quên xuất hiện lại trong phiên mà không làm sai lịch. |

Câu hỏi mở:
- Tiến độ theo từng máy hay theo tài khoản? Màn Tiến độ đang nói dữ liệu "chỉ được lưu trên thiết bị này", trong khi lượt ôn Card đã đồng bộ lên server.
- Bỏ thẻ đã duyệt là `REJECTED` (giữ lịch sử ôn) hay xoá hẳn?
- Lần hỏi lại trong phiên có ghi `CardReview` và tính vào tỉ lệ nhớ không?
- Quy tắc heatmap P-07 (Q2 trong [kiến trúc](architecture.md)) áp cho Card thế nào? Photo v1 giữ lại bao lâu trong phép tính?

## Đợt 14 — Nối gia sư với thẻ (có code 29/11)

Đã chọn: gia sư viết thẻ nháp lúc `finish`; thẻ từ slide chạy bằng provider phía server; có form tự viết thẻ.

| # | Vấn đề | Bằng chứng | Hướng gợi ý | Xong khi |
|---|---|---|---|---|
| 7 | Card chỉ sinh từ Capture. Có slide mà không chụp thì không có thẻ; không tự viết thẻ được; môn `TUTOR_FREE` không thể có thẻ. | `server/src/cards/card-generation.service.ts`, `server/src/cards/draft-writer.ts` (nơi duy nhất tạo Card) | Sinh thẻ từ slide/khoảng slide người học chọn; form tự viết thẻ. | Tạo được thẻ từ slide không có ảnh chụp và thẻ tự viết, ôn được như thẻ khác. |
| 8 | Gia sư đọc kết quả ôn thẻ nhưng không trả lại gì cho vòng ôn: điểm yếu chỉ nằm trong `assessment`, thẻ hay quên không mở được buổi học lại. | `server/src/tutor/tool-schemas.ts` (`finish`), `server/src/tutor/learner-profile.ts` | Từ điểm yếu và câu check sai tạo thẻ nháp; nút "Học lại với gia sư" trên thẻ hay quên, điền sẵn mục tiêu. | Buổi học có điểm yếu tạo thẻ trong Draft inbox; từ thẻ hay quên mở được buổi học đúng nội dung. |

Ràng buộc: thẻ AI luôn là `DRAFT`, chỉ `ACCEPTED` vào lịch ôn (P-03); thẻ cần trích đoạn nguồn (D-04); không tự gắn slide (D-10). Quyền gia sư hai tầng giữ nguyên.

Câu hỏi mở:
- Thẻ từ môn `TUTOR_FREE` không có tài liệu thì ghi nguồn gì, cờ `SUSPECT` hiểu thế nào?
- Thẻ từ gia sư do chính gia sư viết lúc `finish` (tốn hạn mức CLI) hay do AI provider của người học sinh sau?
- Tránh tràn Draft inbox: trần số thẻ mỗi slide/buổi, khử trùng với thẻ đã có.

## Đợt 15 — Ôn thi (có code 29/11)

Đã chọn: giãn lịch đơn giản (nhân đôi sau bước cuối, tối đa 365 ngày); mỗi môn một ngày thi; ôn trước hạn chỉ để luyện, không ghi.

| # | Vấn đề | Bằng chứng | Hướng gợi ý | Xong khi |
|---|---|---|---|---|
| 9 | Hàng đợi ôn trộn mọi môn; không chọn được môn/chương, không có ngày thi. | `client/app/(tabs)/review.tsx` (`readQueue`), `client/src/queue/card-review-sync.ts` (`listDueCachedCards`) | Lọc theo môn/tuần/chương; ngày thi của môn; chế độ ôn trước hạn. | Ôn riêng một môn khi offline; đặt ngày thi thì thấy còn bao nhiêu thẻ chưa vững. |
| 10 | Lịch cứng bốn bước (mặc định 1/3/7/14 ngày, người học sửa được số ngày): thẻ đã thuộc vẫn quay lại ở bước cuối. Mức tự tin được lưu nhưng không ảnh hưởng lịch. | `client/src/domain/review.ts` (`REVIEW_INTERVAL_DAYS`, `nextReview`) | Cho khoảng ôn giãn tiếp, hoặc thuật toán kiểu SM-2/FSRS; "tự tin nhưng sai" ưu tiên ôn lại. | Test lịch theo chuỗi đánh giá; thẻ nhớ liên tục có khoảng cách vượt bước cuối hiện nay. |

Ràng buộc: server từ chối `nextReviewAt` xa hơn 366 ngày và bắt `stepAfter = 0` khi quên (`server/src/cards/reviews.service.ts`); lịch phải tính được khi offline.

Câu hỏi mở:
- Ôn trước hạn để luyện thi có đổi lịch dài hạn không?
- Giữ cài đặt bốn khoảng ngày của người học hay thay hẳn? Chuyển `reviewStep` của thẻ cũ thế nào?
- Ngày thi gắn với môn hay với từng kỳ (giữa kỳ, cuối kỳ)?

## Chưa nên làm

Knowledge graph, embedding, Android, thêm AI provider: không sửa các chỗ hở ở trên. Embedding chỉ xét lại nếu `match-eval` trên ảnh thật dưới mục tiêu.
