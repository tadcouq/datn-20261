# Thiết kế: gộp cấu hình AI (Đợt 18)

Chủ dự án duyệt ngày 05/12/2026. Nghiên cứu nền: AI làm 4 việc — soạn thẻ (BYOK, AI hệ thống từ env,
Apple trên máy/PCC), đọc chữ ảnh chụp (Apple Vision hoặc Claude CLI trên máy chủ), đọc trang scan lúc
ingest (Tesseract rồi Claude CLI), gia sư (chỉ CLI Claude/Codex tự host). Người học thấy ba chỗ tách rời
và không hiểu "trên máy" để làm gì; OCR máy chủ lại bị khoá sau công tắc gia sư.

## Mục tiêu
- Một màn "AI" chia theo việc AI làm: **Soạn thẻ ôn**, **Đọc chữ trong ảnh**, **Gia sư AI**; mỗi mục một
  dòng nói dữ liệu nào rời máy. Một lối vào từ Cài đặt; mọi nút "cấu hình AI" khác trỏ về đây.
- OCR máy chủ không cần bật gia sư: chỉ cần máy chủ mở Claude Agent cho thành viên (`offered`) và runtime
  `CLAUDE_CLI` sẵn sàng. Bước đọc trang scan dùng cùng cổng nên nới theo.
- `GET /me/ai-provider` trả thêm `systemAvailable` để màn biết có "AI của máy chủ" cả khi người học đã có khoá.

## Không làm / phản mục tiêu
- Không cho gia sư dùng khoá BYOK; không đổi quyết định gia sư chỉ chạy CLI tự host (`architecture.md` §3.3).
- Không đổi cách lưu khoá, SSRF guard, cảnh báo DeepSeek (D-14), khoá PCC khi thiếu entitlement (D-13).
- Không chạm web `/admin`.

## Approaches
- **Chọn: gộp màn + gỡ ràng buộc OCR** (client + một điều kiện ở server + một trường contract).
- Chỉ gộp giao diện: nhỏ hơn nhưng giữ ràng buộc khó hiểu (OCR cần bật gia sư).
- Gộp + gia sư BYOK: cần runtime mới chạy vòng lặp công cụ theo người học, đổi quyết định cố định.

## Thiết kế
- Server: `server-ocr.service.ts` bỏ kiểm tra `optedIn`; `ai-provider.service.ts#get` trả
  `systemAvailable: this.ai.systemConfig() !== null`; contract cập nhật (`AiProviderConfig`, mô tả 403 của
  `POST /captures/ocr`).
- Client: route `/ai` (`client/app/ai.tsx`) với 3 mục. Logic lựa chọn "Soạn thẻ" là hàm thuần
  `cardAiChoices` (`client/src/domain/ai-choices.ts`) dùng chung với bước 4 thiết lập (`setup-ai.tsx`).
  "AI của máy chủ" chọn bằng `deleteAiProvider()` (khi đang USER). "Khoá API của tôi" mở `/ai-provider`,
  màn này chỉ còn form khoá (tiêu đề "Khoá API (nâng cao)"); phần Apple và OCR chuyển sang `/ai`.
  Mục Gia sư dùng lại `TutorSetting`. Cài đặt thay hai hàng (AI tạo thẻ, Gia sư) bằng một hàng "AI";
  các nút trong tab Card trỏ `/ai`.

## Để lại cho người làm
Tên component con, chữ cụ thể, thứ tự lựa chọn trong mỗi mục.
