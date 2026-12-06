# StudySnap: mục lục chi tiết quyển báo cáo ĐATN (bước 1)

Khung 5 chương do chủ dự án chốt ngày 06/12/2026. Định dạng theo mẫu ĐATN của HUST (bỏ hướng dẫn LaTeX), tham khảo
quyển DKHPTD (cũng 5 chương, gộp đóng góp và kết luận vào Chương 5). Trích dẫn IEEE.

**Nguồn viết tắt.** `W` = file Word đang viết; `TD` = `docs/thesis-draft.md`; `PB` = `docs/product-brief.md`;
`AR` = `docs/architecture.md`; `ST` = `docs/status.md`; `DP` = `docs/deployment.md`; `AF` = sơ đồ trong `archify/`.

**Đánh dấu.** ✅ đã có, chỉ chỉnh · ✏️ có nguồn, cần viết lại · 🆕 viết mới · 📷 bạn tự chụp ảnh · 📊 bạn tự làm khảo sát.

Số trang là mục tiêu, lấy theo mẫu HUST.

---

## Phần đầu

| Mục | Nguồn | Trạng thái |
|---|---|---|
| Lời cảm ơn (100–150 từ) | — | Bạn tự viết |
| Tóm tắt nội dung đồ án (200–350 từ, viết thành đoạn văn) | Toàn bộ quyển | 🆕 viết sau cùng |
| Abstract (tuỳ chọn) | Bản dịch Tóm tắt | 🆕 viết sau cùng |
| Danh mục hình vẽ, bảng biểu | Word tự sinh | — |
| Danh mục thuật ngữ và từ viết tắt | OCR, LLM, BYOK, SRS, ITS, JWT, API, OTA… | 🆕 |

## Chương 1. Giới thiệu đề tài (khoảng 6–9 trang, dài hơn mẫu vì gộp khảo sát và lý thuyết)

| Mục | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| 1.1 Đặt vấn đề | "3 không": khoảng trống quay lại, công cụ, thói quen. Chỉ nêu vấn đề, không nêu giải pháp. | W 1.1 | ✅ Bỏ câu nói về Studysnap và phạm vi (chuyển sang 1.4–1.5) |
| 1.2 Khảo sát | 1.2.1 Khảo sát người học (giả thuyết H1–H6, phiếu khảo sát); 1.2.2 Khảo sát ứng dụng có sẵn (Anki, Quizlet, RemNote, NotebookLM, ChatGPT Study mode, Khanmigo) kèm bảng so sánh; 1.2.3 Nhận xét và khoảng trống | TD 2.1–2.2 | ✏️ cập nhật thông tin ứng dụng; 📊 số liệu khảo sát |
| 1.3 Cơ sở lý thuyết | 1.3.1 Hiệu ứng chụp ảnh và ghi nhớ; 1.3.2 Gợi nhớ chủ động và ôn giãn cách; 1.3.3 Hiệu chỉnh siêu nhận thức; 1.3.4 🆕 Học với gia sư và AI (Bloom, VanLehn, tự giải thích, pretesting, rủi ro AI không có rào chắn) | W 1.2 + TD 2.4 | ✏️ hợp nhất ở bước 2 |
| 1.4 Mục tiêu và phạm vi | Mục tiêu sản phẩm và mục tiêu giáo dục; đối tượng; phạm vi (iPhone, tự host) | W 1.3 + TD 2.3 | ✏️ **sửa phạm vi**: W đang ghi iOS và Android, heatmap, chia sẻ ảnh, AI để sau |
| 1.5 Định hướng giải pháp | Hướng tiếp cận, mô tả ngắn giải pháp, đóng góp chính | W 1.4 | ✏️ cập nhật theo sản phẩm hiện tại |
| 1.6 Bố cục đồ án | Đoạn văn mô tả Chương 2–5 | — | 🆕 |

## Chương 2. Phân tích yêu cầu (9–11 trang)

| Mục | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| 2.1 Tác nhân | Người học, thành viên được mời, chủ máy chủ, hệ thống AI | TD 2.5 | ✏️ |
| 2.2 Tổng quan chức năng | 2.2.1 Use case tổng quát; 2.2.2–2.2.5 phân rã: Quản lý môn học và tài liệu, Chụp bài và thẻ ôn, Ôn tập, Học với gia sư AI | TD 2.6, PB 5 | ✏️ + 🆕 sơ đồ use case |
| 2.3 Quy trình nghiệp vụ | Vòng học: chụp → khớp slide → thẻ nháp → duyệt → ôn; buổi học với gia sư (thăm dò → lộ trình → giảng/kiểm tra → tổng kết) | PB 6.2, UC-04, UC-06 | 🆕 biểu đồ hoạt động |
| 2.4 Đặc tả use case (4–7 UC) | Chụp bài gắn slide; Duyệt thẻ AI; Ôn tập offline; Học với gia sư; Thiết lập lần đầu; Chia sẻ môn học | TD 2.7, PB 7 | ✏️ bảng đặc tả theo mẫu |
| 2.5 Yêu cầu phi chức năng | Offline-first, riêng tư, bảo mật khoá API, hiệu năng OCR, khả dụng, khả năng tiếp cận | TD 2.8 | ✏️ |

## Chương 3. Công nghệ sử dụng (≤ 10 trang)

Mỗi công nghệ nêu: giải quyết yêu cầu nào ở Chương 2, các lựa chọn thay thế, lý do chọn.

| Mục | Nguồn | Trạng thái |
|---|---|---|
| 3.1 Client: Expo / React Native, SQLite, Apple Vision, Apple Intelligence, widget | TD 3.1–3.2, 3.7 | ✏️ |
| 3.2 Server: NestJS, Prisma/PostgreSQL, Redis + BullMQ, MinIO, LibreOffice/Poppler/Tesseract | TD 3.1–3.2 | ✏️ |
| 3.3 Tích hợp LLM: BYOK nhiều nhà cung cấp, CLI Claude/Codex cho gia sư, công cụ có cấu trúc | TD 3.4 | ✏️ |
| 3.4 Thuật toán lập lịch ôn và so sánh với SM-2, FSRS | TD 3.5 | ✏️ |
| 3.5 Đồng bộ ngoại tuyến (local-first, outbox) | TD 3.6, lý thuyết local-first từ TD 2.4 | ✏️ |
| 3.6 Triển khai: Docker, Caddy, Tailscale | DP | ✏️ |

## Chương 4. Thiết kế và triển khai

| Mục | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| 4.1 Thiết kế kiến trúc | Lựa chọn kiến trúc; biểu đồ gói; thiết kế chi tiết gói | AR, AF runtime-architecture | ✏️ + 🆕 biểu đồ gói UML |
| 4.2 Thiết kế trải nghiệm học tập | Nguyên tắc thiết kế, 5 phút đầu, vòng học chính, cơ chế động lực, phản hồi | TD 4.1–4.5, 4.8 | ✏️ (phần đặc thù ngành Công nghệ giáo dục) |
| 4.3 Thiết kế giao diện | Chuẩn hoá giao diện; luồng màn hình; luồng người dùng; wireframe | TD 4.6–4.7 | ✏️ + bạn cung cấp wireframe |
| 4.4 Thiết kế lớp | 2–4 lớp chủ đạo; 2–3 biểu đồ trình tự (chụp bài, buổi gia sư, đồng bộ outbox) | Mã nguồn | 🆕 |
| 4.5 Thiết kế cơ sở dữ liệu | ERD 17 bảng, giải thích các bảng chính | AF database-erd, `schema.prisma` | ✏️ |
| 4.6 Xây dựng ứng dụng | Bảng thư viện và công cụ (có phiên bản); thống kê mã nguồn; minh hoạ chức năng chính | TD 5.1, PB 10 | ✏️ + 📷 |
| 4.7 Kiểm thử | Kỹ thuật kiểm thử; bảng ca kiểm thử 2–3 chức năng; tổng kết | TD 5.2, ST | ✏️ |
| 4.8 Triển khai | Mô hình triển khai, cấu hình | DP | ✏️ |
| 4.9 Đánh giá với người dùng | Kịch bản thử nghiệm và kết quả | — | 📊 bạn tự làm; mình soạn kịch bản |

## Chương 5. Giải pháp đóng góp và kết luận

Mỗi giải pháp gồm: dẫn dắt vấn đề, giải pháp, kết quả. Không lặp lại chi tiết đã viết ở Chương 4, chỉ tham chiếu chéo.

| Mục | Nguồn | Trạng thái |
|---|---|---|
| 5.1 Gia sư AI trong khung sư phạm (pha, công cụ có cấu trúc, trí nhớ theo môn) | PB 6 | 🆕 |
| 5.2 Chụp bài gắn slide và thẻ nháp có trích dẫn (OCR trên máy, khớp không dấu) | PB 5.4, TD 3.3 | 🆕 |
| 5.3 Lịch ôn có hiệu chỉnh độ tự tin, chạy offline | TD 3.5–3.6 | 🆕 |
| 5.4 Kết luận (đã làm được, chưa làm được, so sánh, bài học) | PB 8–9 | 🆕 |
| 5.5 Hướng phát triển (Android/web, FSRS, đánh giá hiệu quả học tập…) | TD 5.4, PB 9 | ✏️ |

## Phần cuối

- Tài liệu tham khảo (IEEE; không dùng slide bài giảng, Wikipedia, trang web thường)
- Phụ lục: ERD đầy đủ; danh sách API; ma trận yêu cầu FR-01…FR-23; prompt gia sư; phiếu khảo sát 📊

---

## Đồng bộ tài liệu với mã nguồn (kết quả kiểm tra)

- Nhánh `main`, HEAD `b96bf38`. Từ khi viết `thesis-draft.md` (`8afaad4`) chỉ có commit sửa tài liệu, nên các số
  liệu trong docs vẫn khớp code: 17 bảng (model Prisma), 74 đường dẫn API, 18 migration, 6 prompt gia sư theo pha.
- `graphify-out/` được tạo từ `cc6f1514`, cũ hơn HEAD 173 commit. Chạy `graphify update .` trên máy Mac để làm mới;
  báo cáo không phụ thuộc vào graphify nên không chặn việc viết.
- Phạm vi trong Word (iOS và Android, heatmap, chia sẻ ảnh trong nhóm bạn) lệch với sản phẩm hiện tại (chỉ iPhone,
  thẻ ôn AI, gia sư AI, chia sẻ môn học chỉ đọc). Sẽ sửa ở Chương 1.

## Cần bạn quyết

1. **Tên đề tài** đang là "...kết hợp chia sẻ trong vòng bạn học". Chia sẻ hiện chỉ là chia sẻ môn học chỉ đọc giữa
   thành viên cùng máy chủ, còn gia sư AI lại là phần lớn nhất. Tên đề tài đã đăng ký thì thường không đổi được, nên
   mình sẽ giữ tên và viết phần chia sẻ cho khớp. Bạn xác nhận giúp tên đã chốt với khoa hay còn sửa được.
2. Chương 1 sẽ dài hơn mức 3–6 trang của mẫu vì gộp khảo sát và lý thuyết. Nếu GVHD muốn ngắn, có thể chuyển 1.2.2
   (khảo sát ứng dụng) sang đầu Chương 2.
