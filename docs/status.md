# StudySnap — hiện trạng và lịch sử

Cập nhật gần nhất: **05/12/2026**, `demo` hết Đợt 21. `demo` là nhánh làm việc chính (quy tắc: [agent-rules](agent-rules.md) mục 1); nhánh ngắn hạn chỉ dùng khi nhiều agent làm song song rồi gộp lại.

Tài liệu liên quan: [hồ sơ sản phẩm cho báo cáo](product-brief.md), [README](../README.md), [kiến trúc](architecture.md), [phát triển](development.md), [triển khai](deployment.md). Nhật ký kiểm chứng chi tiết của từng đợt (tên IPA, IP, số đo từng lệnh) nằm trong lịch sử git của file này trước 05/12/2026.

**Sơ đồ Archify** (không đưa vào git): `archify/` ở checkout chính, dựng lại 05/12/2026 bằng Archify 3.3.4 từ candidate `archify/src-20261205/` — `studysnap-runtime-architecture.html`, `studysnap-database-erd.html` (sinh từ `schema.prisma`), `studysnap-db-dataflow.html`, `studysnap-user-journey.html`; bản cũ ở `archify/old-20261123/`, `archify/old-20261117/`. Sau khi đổi Prisma schema, sinh lại ERD bằng `prisma_erd.py`/`erd_candidate.py` trong thư mục candidate rồi chạy `finalize`.

**Graphify (05/12/2026): hiện hành (code-only).** Graph ở `graphify-out/` của checkout chính, dựng bằng `graphify update .` từ `demo` @ `cc6f151`: 451 file, 3.140 node, 6.979 cạnh, 125 cộng đồng. Phần tài liệu chưa vào graph (`/graphify . --update`, tốn token LLM, chủ dự án quyết định). `.claude/graphify-out-dot12/`, `.claude/graphify-out-dot10/` là graph cũ. Quy tắc dùng: [agent-rules](agent-rules.md) mục 6.

## 1. Hiện trạng

StudySnap **chưa nghiệm thu là MVP iPhone-first hoàn chỉnh**. Mọi lát cắt đều có code và test tự động; phần còn thiếu chủ yếu là UAT trên iPhone thật, thử với dịch vụ thật và đo chất lượng. Mô tả sản phẩm đầy đủ: [product-brief](product-brief.md).

**Đã có code và test**
- Auth bắt buộc; thiết lập lần đầu 5 bước (máy chủ LAN/Tailscale/HTTPS có lời khuyên kết nối, đăng nhập, cách AI soạn thẻ, môn đầu tiên); tab **Hôm nay** (việc tiếp theo, "Bắt đầu", lịch tháng). Tab: Hôm nay · Môn học · Chụp · Thẻ ôn · Ôn tập.
- Môn ba loại (`FULL`, `PHOTO_NOTES`, `TUTOR_FREE`), theo tuần hoặc chương, sửa/xoá môn, ngày thi, chia sẻ chỉ đọc trong server.
- Tài liệu PDF/PPTX (LibreOffice + Poppler), nhãn Slide giảng/Bài tập, trang scan OCR bằng Tesseract rồi Claude (máy chủ), trình xem slide toàn màn hình.
- Chụp luôn gắn môn; OCR Apple Vision trên máy hoặc Claude trên máy chủ; khớp slide không dấu, tìm ngoài tuần; người học xác nhận slide hoặc `NONE`.
- Thẻ ôn từ ảnh chụp, từ slide, từ gia sư hoặc tự viết; duyệt/bỏ (kể cả thẻ đã duyệt). Provider: BYOK (Anthropic, OpenAI, OpenAI-compatible, Gemini, DeepSeek), Apple Intelligence (`APPLE_ON_DEVICE`, `APPLE_PCC`), AI hệ thống; một màn **AI** cho soạn thẻ, đọc chữ ảnh, gia sư.
- Ôn thẻ offline-first (SQLite + outbox, nhật ký `card_review_log`), lịch giãn theo độ tự tin, ôn theo môn, ôn trước hạn để luyện thi, phiên 10 thẻ rồi mời ôn tiếp, "Luyện lại" thẻ quên, xem slide nguồn.
- Gia sư AI tự host qua CLI (Claude, Codex): PROBE → PREFS → PLAN → TEACH → DONE, lộ trình sơ đồ node, quyền hai tầng, tự đánh giá và nhớ điểm yếu theo môn, viết thẻ nháp cho chỗ hổng.
- Màn **Hiệu suất học** (độ thuộc, tỉ lệ nhớ 8 tuần, thẻ hay quên, sẵn sàng thi, tóm tắt gia sư).
- Ảnh qua `GET /v1/media` (liên kết ký HMAC) nên dùng được với mọi địa chỉ máy chủ; HTTPS qua `tailscale serve` (`scripts/tailscale-https.sh`).
- `/admin`: Tổng quan (quyền thành viên, chi phí gia sư), Người dùng, Gia sư AI, Phiên gia sư, Nhật ký, Dữ liệu; `/status`.
- Nhóm, mã mời, chia sẻ ảnh đã gỡ (Đợt 8.2); ảnh v1 xem ở Cài đặt → Thư viện ảnh cũ.

**Test tự động (05/12/2026, Đợt 21):** server 401/401, client 201/201, `pnpm typecheck` pass. Test Codex đo thời gian ở mục 5 thỉnh thoảng đỏ khi máy tải nặng.

**Đã kiểm chứng khi chạy thật** (tóm tắt; Docker = stack `studysnap-local` build lại, có sao lưu `~/studysnap-backups/` trước mỗi lần)

| Đợt | Ngày | Đã chạy thật |
|---|---|---|
| 3–8 | đến 13/11 | Smoke API trên Docker; buổi gia sư thật với Claude (Đợt 7) |
| 9–10 | 13/11 | Migration `…tutor_runtime`, API admin DB và runtime qua HTTP; Simulator: tab Môn học, lộ trình toàn màn hình |
| OCR máy chủ | 17/11 | `POST /captures/ocr` với ảnh tiếng Việt: 200, chữ đúng; PDF → 400 `OCR_IMAGE_INVALID` |
| 11 | 19/11 | Hai buổi gia sư Claude thật: buổi 2 mở đầu đúng điểm yếu buổi 1; chương qua HTTP; ERD 17 bảng trong `/admin` |
| 12 | 23/11 | Tesseract trên trang scan, dự phòng Claude khi tin cậy < 50; khớp ảnh không dấu ra trang bài tập chương khác; sửa/xoá môn; upload native tên tiếng Việt |
| 13–15 | 29/11 | Phân trang thẻ, bỏ thẻ đã duyệt, ngày thi, thẻ tự viết, sinh thẻ từ slide (provider `FAKE`); migration SQLite v13–v14 trên Simulator |
| 16 | 29/11 | Ảnh qua `/v1/media` đúng địa chỉ khi gọi qua localhost, LAN, IP Tailscale và `X-Forwarded-Host` của `tailscale serve`; liên kết bị sửa → 403 |
| 17 | 05/12 | Simulator: thiết lập bước 1–5 với server thật, Hôm nay có 27 thẻ đến hạn và lịch tháng |
| 18 | 05/12 | `systemAvailable`; OCR máy chủ chạy khi đã tắt gia sư; màn AI trên Simulator |
| 19 | 05/12 | Simulator: Cài đặt có nhóm liên kết trên đầu, "Máy chủ", tab "Thẻ ôn" |
| 20–21 | 05/12 | Simulator: Hiệu suất học theo môn; HTTP: `/admin/users`, `/usage`, `/audit`, phiên phân trang, 401/403; `/admin` chụp bằng Brave headless 6 tab ở 1280px và 390px, không tràn |

**Chưa kiểm chứng**
- **iPhone thật** cho gần như mọi luồng: camera, Vision OCR, offline → online, thông báo, widget, Apple Intelligence (iOS 26.1+), PCC (chờ entitlement Apple), Tailscale/HTTPS thật (`scripts/tailscale-https.sh` chưa chạy), ATS với IP `100.x`.
- **Dịch vụ thật:** key thật của các provider BYOK; đăng nhập Codex từ `/admin` và một buổi học trên Codex; một buổi Claude trọn vẹn tới `finish` trên app; gia sư viết thẻ tốt và trích đúng nguồn.
- **Đo chất lượng:** `match-eval` mới chạy trên 5 ca tự soạn (chưa có ảnh thật); tỉ lệ thẻ AI được giữ; OCR ảnh viết tay/công thức; ingest 30 trang.
- **Thao tác tay trên Simulator** (máy không có công cụ tự chạm; chạm bằng AppleScript chỉ an toàn khi không ai dùng máy): chuyển tháng ở Hôm nay, "Xem lại hướng dẫn bắt đầu", thông báo lỗi kết nối, phần dưới màn AI, màn ôn quá 10 thẻ và "Luyện lại", tab Thẻ ôn "Nháp | Đã duyệt", "Tự viết thẻ", ô ngày thi, quản lý chương, nút 44pt trong màn gia sư, sơ đồ thu nhỏ trên thẻ gia sư.
- **Web quản trị:** trình đọc màn hình thật, thao tác bàn phím bằng tay, chế độ sáng.
- `redocly lint` cho `contracts/openapi.yaml` (không có `@redocly/cli` trong repo; YAML parse được).
- IPA ký bằng personal team không dựng được (Push + App Group); chỉ phát bản unsigned (`../studysnap-ipa/`).

**Bước tiếp theo cho chủ dự án**
1. UAT trên iPhone thật với IPA mới nhất (`../studysnap-ipa/`), theo mục "Gate tiếp theo".
2. Gửi ~20 ảnh thật kèm slide đúng để đo bằng `match-eval`; thử một PDF scan khó đọc.
3. Đăng nhập Codex trong `/admin`, chạy một buổi học; muốn dùng Codex trên production thì bổ sung `CODEX_*`, `OPENAI_API_KEY` và volume `codex_home` vào `deploy/docker-compose.production.yml`.
4. Duyệt các giả định còn chờ (mục 3).
5. Sau mỗi lần kéo code: build lại `api` + `deck-worker` ([deployment](deployment.md)) và build lại app.

Nếu mở gia sư cho thành viên, dùng API key (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`) thay cho đăng nhập gói cá nhân (cảnh báo ở [deployment](deployment.md)).

### Trạng thái theo lát cắt

| Phạm vi | Còn thiếu trước nghiệm thu |
|---|---|
| Auth bắt buộc (đăng nhập/đăng ký, thiết lập lần đầu, Cài đặt → Máy chủ đổi URL API) | UAT login/đăng ký/logout/đổi tài khoản trên thiết bị |
| Vận hành server (`scripts/setup-server.sh`, `/status`) | Chạy thử `production` trên VPS Linux thật với domain |
| Course/Week | Integration test với API thật |
| PDF/PPTX picker + Deck ingest worker | App-kill/restart/offline UAT; PPTX, failure fixtures, đo 30 trang |
| Slide browser + viewer | UAT ảnh qua `/v1/media` trên iPhone thật |
| Capture + OCR Apple Vision (`client/modules/vision-ocr`) + xác nhận | UAT kill app/offline ≥5 lần; đo OCR ảnh rõ/mờ/loá; top-1/top-3 trên ~20 ảnh |
| AI provider (BYOK) | Thử key thật cho Anthropic/OpenAI/OpenAI-compatible/Gemini/DeepSeek |
| Thẻ AI nháp + tab Thẻ ôn | UAT; đo tỉ lệ thẻ được giữ |
| Ôn thẻ (`GET /cards/due`, `POST /reviews/sync`) | UAT offline → online; ôn trên 2 máy cùng tài khoản |
| Gia sư AI, `/admin` | Xem "Chưa kiểm chứng" ở trên |

### Gate tiếp theo

- UAT K2/K3/K4/K16 (mục 5) và luồng Course → Week → upload PDF/PPTX → READY → thumbnail trên API thật.
- UAT Capture/Vision OCR/xác nhận trên iPhone; thử key thật cho các provider; UAT ôn thẻ offline → online.
- Apple Intelligence: UAT trên iPhone iOS 26.1+ (on-device) và iOS 27 (PCC khi có entitlement); đo tỉ lệ giữ thẻ so với provider ngoài; UAT deep link/thông báo sau UIScene.
- Gia sư: UAT một buổi trọn vẹn (tới `finish`) trên app, cả khi mất mạng và khi app vào nền; đo chất lượng giảng và trích dẫn slide; xử lý các lỗi nhỏ hoãn (mục 5).
- UAT ít nhất một iPhone cũ và một iPhone mới; dark mode, VoiceOver, màn hình nhỏ.
- Đo ingest 30 trang, matching top-1/top-3 và chất lượng thẻ theo rubric trong [kiến trúc](architecture.md).

Một yêu cầu chỉ ghi "đạt" khi có: nguồn đặc tả, OpenAPI/schema, implementation client/server, automated test, kết quả chạy và môi trường, kiểm tra NFR/security/privacy liên quan. Có code không đồng nghĩa đã nghiệm thu.

## 2. Quyết định phạm vi

| Chủ đề | Quyết định |
|---|---|
| OCR trang tài liệu | Trang PDF không có lớp chữ (scan) được OCR một lần lúc ingest bằng Tesseract (`vie+eng`) trong deck-worker, text lưu vào `Slide.text`, `textSource` ghi nguồn. Trang Tesseract vẫn đọc dưới 15 ký tự hoặc độ tin cậy dưới 50 thì deck-worker nhờ Claude CLI (`haiku`) đọc khi máy chủ đã mở Claude Agent cho chủ deck (`DECK_OCR_FALLBACK=CLAUDE_CLI`; local bật, production mặc định `NONE`). Quyết định 23/11/2026. |
| Phạm vi khớp ảnh | Khớp trong tuần/chương đã chọn trước; điểm LOW thì tìm thêm trong cả môn. Vẫn không tự gắn (quyết định 23/11/2026). |
| OCR Capture | Mặc định Apple Vision on-device. Người học có thể chọn OCR server qua Claude CLI (haiku); ảnh chỉ nằm trong bộ nhớ một lượt, không lưu; Capture chỉ nhận text (chủ dự án quyết định 17/11/2026). |
| AI provider | Người dùng chọn provider bằng key riêng; có provider hệ thống mặc định. Bắt buộc mã hoá key và SSRF guard. |
| Đăng nhập provider | Claude và Gemini giữ API key (Anthropic cấm app bên thứ ba dùng OAuth/hạn mức gói Claude; Google không có OAuth tính vào gói AI). OpenAI "Sign in with ChatGPT" cần client ID `oaiapp_…` của OpenAI, chưa code. |
| Xác nhận slide | Không tự gắn; luôn chọn slide hoặc `NONE`; tối đa 4 ứng viên. |
| Runtime gia sư | Claude CLI và Codex CLI. Antigravity (`agy`) không hỗ trợ, xem [kiến trúc](architecture.md). |
| Hoãn post-MVP | iOS Share Extension, migration Photo v1 sang Card, Highlight/StudyNote, Course Pack, Android, fallback chain provider. |
| Quality gate | Mục tiêu đo và báo cáo trên dataset nhỏ, không chặn phát triển. |
| Tách repo | Giữ monorepo tới khi bảo vệ xong. Nếu tách: chốt OpenAPI làm nguồn sự thật, viết lại `server/Dockerfile` và compose/`deploy/`/`scripts/`, tách CI bằng `git filter-repo`. |

Hạng mục chưa làm (post-MVP hoặc chờ đo):
- Cho gia sư dùng khoá API riêng của người học (cần runtime mới chạy vòng lặp công cụ theo người học; đổi quyết định "Runtime gia sư" ở trên, chủ dự án quyết).
- Chuyển toàn app sang token giao diện `client/src/theme/tokens.ts` (còn 112 cỡ chữ viết thẳng), thay `Alert.alert` bằng lỗi tại chỗ, bộ chọn ngày cho ngày thi.
- Migration Photo v1 sang Card `PHOTO` (Photo v1 chạy song song). Nếu làm: Course "Chưa phân loại", `photos` → `Capture` + Card `PHOTO`, `review_logs` → `card_reviews` giữ timestamp/confidence/grade/step, không xoá bảng/file cũ cho tới khi kiểm chứng và có rollback.
- `Highlight`, `StudyNote`, `AiUsage`, `CoursePack` (chưa có trong schema; Course Pack phải thiết kế lại vì nhóm đã gỡ).
- Sync theo cursor, fallback chain giữa provider, ma trận capabilities, Share Extension, Android/web, embedding (chỉ làm nếu `match-eval` trên ảnh thật vẫn dưới mục tiêu); dataset ảnh thật cho `match-eval` và tỉ lệ Card được chấp nhận;
- Từ Đợt 12: tách một ảnh trang bài tập thành nhiều câu/slide; khớp tới từng câu trong trang; match lại Capture `PENDING` của tuần khác khi deck mới `READY` (hiện chỉ match lại trong tuần của deck); cache token slide hoặc `pg_trgm` khi một môn vượt ~5.000 slide; load/NFR, restore drill, device UAT.

## 3. Giả định chờ chủ dự án duyệt

**Đợt 8 (spec §6, bảy giả định)**

1. "Chia sẻ với thành viên trong server" áp cho **môn học** (tài liệu + thẻ đã duyệt, chỉ đọc), không phải ảnh lẻ như nhóm cũ.
2. Ảnh chụp và OCR không được chia sẻ vì là ghi chú cá nhân.
3. Môn không phải `FULL` dùng một tuần ẩn thay vì bỏ khái niệm tuần khỏi schema.
4. Mode không đổi được sau khi tạo.
5. Ảnh Photo v1 cũ giữ lại ở chế độ chỉ đọc, không chuyển thành capture v2.
6. Bỏ hẳn báo cáo vi phạm; host chỉ có công tắc tổng.
7. Thêm công tắc tổng `courseSharing` của host dù yêu cầu gốc chỉ nêu lựa chọn của thành viên.

**Đợt 9 (spec §9, sáu giả định)**

1. Trần 16 node cho một phiên.
2. `finish` bị chặn khi còn node chưa có câu kiểm tra; người học muốn dừng thì dùng `early`.
3. Admin không xoá được User, chỉ vô hiệu hoá bằng `deletedAt`.
4. `TutorPlanNode`, `TutorEvent`, `AuditLog` chỉ đọc trong trình DB.
5. Phiên gia sư cũ đang chạy không bị buộc qua pha PREFS.
6. Zoom trên app bằng nút, không bằng cử chỉ.

**Đợt 10:** runtime mặc định là lựa chọn cho cả server (người học không tự chọn runtime).

**Đợt 11 (19/11)**

1. Hồ sơ người học tính theo môn, lấy 5 phiên kết thúc gần nhất; không có bảng hồ sơ riêng (đọc từ `TutorSession.assessment`).
2. Ôn bài cũ là 2–3 câu `probe` do prompt điều khiển; server không ép số câu.
3. Kết thúc sớm chờ gia sư tổng kết tối đa 90 giây; tiến trình đã dừng thì đóng ngay không đánh giá.
4. Môn mới mặc định "Theo bài/chương".
5. Chỉ xoá được chương rỗng, môn giữ ít nhất một chương; giới hạn số chương bằng `MAX_COURSE_WEEKS`.
6. Chuyển môn cũ sang chương giữ tên "Tuần n"; các chương còn ngày vẫn được chọn mặc định theo ngày hiện tại. Đổi ngược về tuần chỉ có ở API, chưa có nút.
7. Sơ đồ quan hệ nằm trong `graph.js` (không thêm file JS mới); chạm bảng mở chi tiết cột.

**OCR server (17/11)**

1. Chế độ OCR lưu trên máy (`ocrMode` trong SQLite settings), không đồng bộ lên server.
2. OCR server luôn dùng `CLAUDE_CLI` với model `haiku` cố định, kể cả khi runtime mặc định của gia sư là Codex.
3. ~~Dùng chung cổng quyền của gia sư~~ — bỏ ở Đợt 18: chỉ cần host mở Claude Agent cho thành viên, không cần tự bật gia sư.
4. Lỗi hoặc offline thì app tự lùi về Apple Vision và báo bằng một thông báo; không có hàng đợi để OCR server chạy lại sau.
5. Giới hạn 20 lần/phút mỗi người, ảnh tối đa 5 MiB, app thu ảnh về 2048 px JPEG 0,8.

**Đợt 12 (23/11, khớp ảnh chụp)**

1. Gắn ảnh vào slide của tuần/chương khác **không** chuyển ảnh sang tuần đó: Capture (và thẻ sinh ra) vẫn ở tuần lúc chụp; gia sư của tuần chứa slide không thấy ảnh này.
2. Giữ mã lỗi `CAPTURE_SLIDE_NOT_IN_WEEK` dù luật đã nới thành "cùng môn", để không đổi hợp đồng với client.
3. Nhãn tài liệu đổi bằng nút "Đổi loại" trên màn môn học sau khi tải lên, không chọn ngay lúc tải (lúc tải cần thêm cột vào hàng đợi upload SQLite). Server vẫn nhận `kind` khi upload. Deck đọc từ cache offline không có nhãn.
4. Bỏ dấu khi khớp làm vài từ khác nghĩa trùng nhau ("cây" và "cậy"), nên slide không liên quan được thêm chút điểm; vẫn lấy điểm cao hơn giữa có dấu và không dấu.
5. Tesseract chạy trên ảnh trang 150 dpi đã render cho slide; Tesseract lỗi hoặc thiếu thì trang giữ text rỗng, deck vẫn `READY` (ghi log `deck.ocrFailed`).
6. Chủ dự án duyệt (23/11) Claude CLI làm OCR dự phòng. Cách làm: chỉ cho trang Tesseract vẫn dưới 15 ký tự hoặc có độ tin cậy trung bình dưới 50; chủ deck phải qua cùng cổng với OCR khi chụp (từ Đợt 18 chỉ cần host mở Claude Agent cho thành viên), nếu không thì giữ text Tesseract. `deck-worker` gắn chung volume `claude_home` với `api`. Docker local bật sẵn (`DECK_OCR_FALLBACK=CLAUDE_CLI`), production mặc định `NONE` vì dùng gói đăng nhập cá nhân của host cho tài liệu thành viên có thể trái điều khoản; bật trên production thì nên dùng `ANTHROPIC_API_KEY`.
7. "Xoá môn học" là lưu trữ (`archivedAt`), không xoá hẳn dữ liệu và chưa có màn khôi phục; muốn khôi phục phải sửa DB. Ảnh chụp hoặc tài liệu của môn còn nằm trong hàng đợi trên máy lúc xoá sẽ gửi lỗi (môn không còn).

**Đợt 13 (29/11, khép vòng ôn)** — chủ dự án đã chọn: bỏ thẻ đã duyệt là `REJECTED` (giữ lịch sử ôn); tiến độ lưu trên máy; thẻ "Quên" hỏi lại chỉ để luyện. Còn chờ duyệt:

1. (Không còn áp dụng: lịch 8 tuần đã thay bằng lịch tháng ở Hôm nay, Đợt 17, đếm cả ôn thẻ và ảnh chụp; màn `/progress` xoá ở Đợt 20.)
2. Hỏi lại trong phiên chỉ áp cho Card, không cho ảnh Photo v1; mỗi thẻ hỏi lại tối đa một lần mỗi phiên; lần luyện lại cần chờ 3 giây nhưng không hỏi mức tự tin.
3. Môn được chia sẻ phóng to thumbnail thay cho ảnh đầy đủ (endpoint ảnh đầy đủ chỉ cho chủ môn); môn của mình mở ảnh đầy đủ, lỗi thì dùng thumbnail.
4. Sửa/bỏ thẻ đã duyệt làm ở tab Thẻ ôn → "Đã duyệt", chưa có ngay trong màn ôn.
5. Widget nói "thẻ đến hạn" cho cả thẻ và ảnh v1.

**Đợt 14 (29/11, nối gia sư với thẻ)** — chủ dự án đã chọn: gia sư viết thẻ lúc `finish` (dùng hạn mức CLI của server); thẻ từ slide chỉ chạy bằng provider phía server. Còn chờ duyệt:

1. Tối đa 5 thẻ mỗi buổi; thẻ gia sư là `DRAFT`, không gắn `captureId` (để sinh lại thẻ của ảnh chụp không xoá chúng), chỉ gắn `slideId` khi trích slide.
2. Thẻ gia sư không có trích dẫn vẫn là `OK`; có trích dẫn mà không khớp nguồn thì `SUSPECT` như thẻ AI thường.
3. Thẻ tự viết vào thẳng `ACCEPTED` (P-03 chỉ áp cho thẻ AI), `sourceQuote` rỗng, lần ôn đầu là ngày mai.
4. "Học lại với gia sư" chỉ hiện ở lượt luyện lại thẻ vừa quên (và lượt ôn trước hạn), mục tiêu là "Học lại: <mặt trước>".

**Đợt 15 (29/11, ôn thi)** — chủ dự án đã chọn: giãn lịch đơn giản; mỗi môn một ngày thi; ôn trước hạn chỉ để luyện. Còn chờ duyệt:

1. Bước 0–3 giữ bốn khoảng ngày; sau đó mỗi bước nhân đôi khoảng cuối, tối đa 365 ngày (bước 10). Photo v1 giữ lịch cũ.
2. "Tự tin" là mức 4–5: quên khi tự tin thì hẹn lại sau 12 giờ thay vì 1 ngày; mơ hồ khi tự tin thì lùi một bước.
3. "Thẻ chưa vững" là thẻ chưa tới bước 2 (khoảng 7 ngày mặc định).
4. Lọc chỉ theo môn (chưa theo tuần/chương); lọc theo môn thì không có ảnh Photo v1.
5. **Thứ tự triển khai:** server phải lên bản Đợt 15 trước app. Server cũ từ chối bước > 3 (422), outbox trên máy sẽ bỏ lô đó.

**Đợt 16 (29/11, ảnh qua API, Tailscale/HTTPS)** — chủ dự án đã chọn: ảnh đi qua API; chỉ viết script và tài liệu cho `tailscale serve`, không bật trên máy; giữ màn đổi máy chủ, thêm hướng dẫn lỗi. Còn chờ duyệt:

1. Liên kết ảnh ký HMAC bằng khoá suy từ `JWT_ACCESS_SECRET` (đổi secret thì liên kết cũ hết hiệu lực, chỉ sống 300 giây); không cần đăng nhập để tải ảnh khi có liên kết; `/media` không tính rate limit.
2. Ngoài môi trường production, API tin `X-Forwarded-*` từ loopback và mạng riêng (để `tailscale serve`/Docker hoạt động). Ai trong mạng riêng giả header thì chỉ đổi được liên kết trả về cho chính họ.
3. `MEDIA_DOMAIN` và block MinIO trong Caddy của production chưa gỡ (không còn dùng cho ảnh); gói `@aws-sdk/s3-request-presigner` còn trong dependency dù không dùng.

**Đợt 17 (05/12, thiết lập lần đầu + tab Hôm nay)** — chủ dự án đã chọn: làm phần mở đầu trước (rồi Tiến độ, rồi web quản trị); thiết lập rẽ nhánh "Máy chủ của tôi" / "Được bạn bè mời"; tab Hôm nay thay tab Tiến độ; tính toàn bộ trên app, không đổi server. Còn chờ duyệt:

1. Người dùng cũ (đã đăng nhập, hoặc còn môn trong cache) không bị đưa vào thiết lập; cờ tự đặt.
2. Chỉ bước AI và bước môn đầu bỏ qua được; đăng nhập bắt buộc. Bước AI chỉ có "Tiếp tục" (kiêm bỏ qua); "Để máy chủ lo" chỉ hiện khi `source = SYSTEM`.
3. Bước server cho "Vẫn lưu và tiếp tục" khi kiểm tra thất bại (máy chủ có thể đang tắt lúc cài).
4. "Xem lại hướng dẫn bắt đầu" trong Cài đặt mở lại bước 4–5, không phải bước 1–3 (đổi máy chủ cần đăng xuất qua Cài đặt → Máy chủ).
5. "Việc tiếp theo" ưu tiên: thẻ đến hạn → thẻ nháp → ảnh chưa gắn slide → chưa có môn → môn FULL chưa có tài liệu → gia sư đang dở → chụp bài; ước 30 giây/thẻ. Số "Thẻ đến hạn" chỉ tính Card, không tính ảnh v1.
6. Ngày học = có lượt ôn Card/v1 hoặc có ảnh (cả `capture_jobs`), theo giờ máy; chuỗi ngày học dùng cùng định nghĩa. Đổi nhãn "Độ hiệu chỉnh" → "Tự đánh giá đúng", "Chuỗi mềm" → "Chuỗi ngày học".
7. `shortcut:` "môn FULL chưa có tài liệu" dựa vào `deck_cache`, chỉ đầy khi đã mở tuần của môn, nên có thể gợi ý tải tài liệu dù server đã có.

**Đợt 18 (05/12, gộp cấu hình AI)** — chủ dự án đã chọn: gộp màn + gỡ ràng buộc OCR khỏi công tắc gia sư; gia sư giữ CLI tự host. Còn chờ duyệt:

1. `/ai` là màn tổng; `/ai-provider` giữ Apple + form khoá (tiêu đề "Chi tiết soạn thẻ") thay vì chỉ còn form khoá như spec, vì phần Apple mang lý do không hỗ trợ, cảnh báo tiếng Việt và PCC.
2. "AI của máy chủ" hiện khi `systemAvailable`; chọn nó xoá cấu hình riêng của người học (`DELETE /me/ai-provider`).
3. Bước đọc trang scan lúc ingest (`DECK_OCR_FALLBACK=CLAUDE_CLI`) cũng không còn cần chủ deck bật gia sư.

**Đợt 19 (05/12, sửa UI/UX nhanh theo ui-ux-pro-max)** — chủ dự án chọn "đợt sửa nhanh trước", chuyển token toàn app để sau. Còn chờ duyệt:

1. Ô ngày thi vẫn nhập tay (gợi ý "Ví dụ 2026-12-20"): thêm bộ chọn ngày cần dependency native và prebuild lại.
2. "Dev mode" đổi thành "Máy chủ" (công tắc "Dùng máy chủ khác"), không ẩn đi vì người dùng Tailscale/HTTPS cần nó.
3. Cài đặt đưa nhóm liên kết (AI, Máy chủ, Xem lại hướng dẫn, Thư viện ảnh cũ) lên đầu; các khối khác giữ nguyên thứ tự.

**Đợt 20–21 (05/12, hiệu suất học và web quản trị)** — chủ dự án đã chọn: số liệu thẻ tính trên máy, phần gia sư lấy từ server; web quản trị sửa UI + thêm việc thiếu; làm hiệu suất học trước. Còn chờ duyệt:

1. Xoá màn `/progress` cũ: lịch 8 tuần đã có lịch tháng ở Hôm nay; "Tự đánh giá đúng" dời sang `/performance`.
2. Xu hướng chỉ tính lượt ôn có trên máy này (cài lại app thì mất lịch sử trên máy; server vẫn giữ `CardReview`). "Hay quên" tính 30 ngày; tuần bắt đầu thứ Hai, giờ máy.
3. `GET /admin/tutor/sessions` đổi sang `{rows, total, page, size}` (trước là mảng 50 phiên; chỉ web admin dùng).
4. `/admin/users` tính hoạt động 30 ngày gần nhất; `lastActiveAt` null nghĩa là "hơn 30 ngày" (ảnh chụp tính mọi lúc). `shortcut:` nạp lượt ôn 30 ngày của trang người dùng vào bộ nhớ; chuyển sang SQL GROUP BY khi server lớn.
5. Hai công tắc quyền (chia sẻ môn, gia sư cho thành viên) gộp vào Tổng quan → "Quyền thành viên"; tab Gia sư AI chỉ còn runtime và đăng nhập CLI.
6. Mã lỗi không còn hiện trong chữ, chỉ ghi vào console trình duyệt.

**Quy tắc cho agent (17/11, [agent-rules](agent-rules.md) mục 6 và 8)**

1. Agent làm trong worktree chỉ ghi chú "có cần build lại graphify không" và để lại lệnh; không tự build lại ở checkout chính. Bản build tài liệu (tốn token LLM) luôn do chủ dự án quyết định.
2. Docker stack `studysnap-local`, Postgres local và Simulator mỗi lúc chỉ một agent dùng; agent khác ghi phần chưa chạy vào "Chưa kiểm chứng".
3. File dùng chung (`contracts/openapi.yaml`, Prisma schema, `docs/status.md`, chuỗi i18n) mỗi lúc một agent sửa, sửa sau cùng.

## 4. Lịch sử theo đợt

Từ Đợt 3, app được thử trên iOS Simulator (Release), không cài iPhone; IPA vẫn đóng gói vào `../studysnap-ipa/`. `git log` giữ commit chi tiết.

**v1 (đến 23/10/2026).** Hướng photo-first/local-first: camera, ảnh private, thư viện, review Photo 1/3/7/14, progress, nhắc ôn, i18n, Dev mode, widget iOS (Small/Medium, build trên Simulator, chưa nghiệm thu máy thật), Social/Group/Share/Moderation, media private, deploy scripts. Không bắt buộc đăng nhập; "môn học" chỉ là chuỗi local; ảnh Photo là đơn vị ôn tập; server chỉ phục vụ Identity/Group/Share. V2 thay bằng auth bắt buộc, Course/Week phía server, PDF/PPTX ingest, Capture/OCR, xác nhận Slide, Card AI nháp, chỉ ôn Card đã chấp nhận. Phần v1 được tái dùng: auth + refresh rotation + ownership RBAC + trace ID + envelope + rate limit, MinIO private + signed URL + Caddy HTTPS, khung migration SQLite, domain review 1/3/7/14, backup/restore. Chi tiết xem [kiến trúc](architecture.md).

**Đợt 0–2 (30–31/10/2026).** Lập kế hoạch MVP iPhone-first (spike → contract → Course/Week → Deck/Slide → picker → Capture/OCR → matching → Card AI → ôn tập), chốt phạm vi 31/10. Sửa K1–K13 từ rà soát code; Course/Week/Deck/Slide; Captures API, Vision OCR, màn xác nhận slide; compose profile `app` (API + deck-worker), `/status`, `scripts/setup-server.sh`, màn đăng nhập có Cài đặt trước đăng nhập. Quyết định: LibreOffice/Poppler/OCR không chạy trong request lifecycle của API; OCR chỉ on-device; Share Sheet hoãn.

**Đợt 3 (01/11).** Card AI + BYOK: `LlmPort` + adapter, key AES-256-GCM write-only, SSRF guard, processor `CARD_GENERATION` (1–3 thẻ, `sourceQuote`, `SUSPECT`), Draft inbox, màn Cài đặt AI provider. K14–K16 sửa cùng ngày. UI: tab bar 5 tab SF Symbols, bộ component `client/src/components/ui/`. Còn lại cho đợt đánh bóng: các màn cũ còn style viết thẳng, thư viện cũ chưa căn safe area dưới.

**Đợt 4 (01/11).** Ôn Card: `reviews/sync` kiểm `reviewedAt`/`nextReviewAt`, client tính lịch trên máy và gửi kèm. Giới hạn: event chưa sync mất khi logout, cache tối đa 500 thẻ `ACCEPTED`, mỗi phiên tối đa 10 mục, `GET /cards/due` chưa dùng trong app (để dành widget/nhắc ôn). Dev mode có nút "Đưa thẻ về đến hạn".

**Đợt 5 (01/11).** Apple Intelligence on-device: provider `APPLE_ON_DEVICE`; confirm Capture tạo job `runsOnDevice`, iPhone đọc `GET /captures/:id/card-source`, sinh bằng guided generation rồi `POST /captures/:id/cards/drafts`; server vẫn `finalizeCards`. Giới hạn: context 4K token nên nguồn cắt ~4000 ký tự, chỉ sinh khi app mở, tiếng Việt từ iOS 26.1.

**Đợt 6 (03/11).** `APPLE_PCC` (nguồn ~16.000 ký tự, mã lỗi `APPLE_PCC_QUOTA`/`APPLE_PCC_UNAVAILABLE`) và `DEEPSEEK` (BYOK, host cố định). Điều kiện PCC của Apple: App Store Small Business Program, managed entitlement PCC (xin qua form, bật capability cho App ID `app.studysnap.mobile`, thêm entitlement qua config plugin, tạo lại provisioning profile). Xcode 27.2: plugin `client/plugins/with-scene-lifecycle.js` chuyển sang UIScene life cycle mà iOS 27 bắt buộc. Chưa kiểm được trạng thái chip Apple trên iOS 27.2 có đăng nhập.

**Đợt 7 (08–09/11, commit cuối `ddc965d`).** Gia sư AI qua Claude Code CLI + `/admin`.
- Mỗi buổi một tiến trình `claude -p` stream-json (chọn thay cho Agent SDK vì SDK không cho bên thứ ba dùng đăng nhập/hạn mức gói Claude); tool gia sư đi qua MCP loopback (127.0.0.1, bearer token); lịch sử ở `tutor_events`, tiến trình chết thì mở lại và phát lại. Token/chi phí tính theo `total_cost_usd` của CLI.
- Ý tưởng sư phạm tham khảo `learnharness` (AGPL-3.0): không chép code hay prompt, viết lại từ tài liệu Claude Code. UI ghi "Claude Agent (server)", không ghi "Claude Code".
- App: thẻ Gia sư AI, màn `tutor/[sessionId]` đọc SSE kèm `Last-Event-ID`. Đã smoke với Claude thật (đủ các pha, nối lại SSE) và xem trên simulator qua deep link.
- Việc để sau: Practice và knowledge graph, dùng `CLAUDE_AGENT` để sinh card.

**Đợt 8 (12–13/11, `50a700b`, `022ebb4`, `3bbb798`, `cf30de6`).** Tính năng theo phạm vi server: mọi người dùng đăng nhập vào một server do chủ host dựng.
- 8.1 quyền gia sư hai tầng: tắt mặc định (`CLAUDE_AGENT_ENABLED`); admin luôn dùng được; thành viên cần công tắc của host trong `/admin` (`server_settings`) và tự bật trong Cài đặt (`PUT /v1/me/tutor`). Lỗi 403 `TUTOR_NOT_OFFERED` / `TUTOR_NOT_ENABLED`. Buổi đang dở vẫn xem/trả lời/kết thúc được sau khi host tắt; không giới hạn mức dùng.
- 8.2 gỡ nhóm, mã mời, chia sẻ ảnh, báo cáo (migration `20261112100000_remove_groups_shares`); object cũ dưới `groups/` dọn một lần bằng script (xem [deployment](deployment.md)). Nhóm được thay bằng chia sẻ theo từng môn học.
- 8.3 loại môn `CourseMode` (`FULL`, `PHOTO_NOTES`, `TUTOR_FREE`; migration `20261112110000_course_mode`): mode không đổi được; 409 `COURSE_MODE_UNSUPPORTED` khi upload deck vào môn không phải `FULL` hoặc tạo capture trong `TUTOR_FREE`; capture `PHOTO_NOTES` là `NONE` ngay. Tab Chụp chỉ còn luồng gắn môn; SQLite v10.
- 8.4 chia sẻ môn trong server (migration `20261112120000_course_sharing`): `PATCH /courses/:courseId`, module `shared` chỉ đọc, công tắc tổng trong `/admin`.
- Còn mở: ba chuỗi "ảnh chụp slide" sai với môn `PHOTO_NOTES`; `/admin` không hiện phiên bản server.

**Đợt 9 (13/11, `4fde873`, `49fa409`, `7020fb9`, `c1caf0b`).** Pha `PREFS` giữa `PROBE` và `PLAN` (`ask_pref` tối đa 4 lần, `prefs_done`, `plan_init` bị từ chối khi chưa có điều kiện); lộ trình tối đa 16 node với `summary`, `quizTarget` (1–3), `quizAsked`, `finish` bị chặn khi còn node chưa kiểm tra trừ khi `early: true` (migration `20261113090000_tutor_prefs_roadmap`, phiên cũ nhận `preferences = '{}'`). App: `PlanGraph.tsx` (`react-native-svg`, native: phải build lại app), bố cục là hàm thuần `layoutPlan` ở cả client và server. `/admin`: tab **Dữ liệu** (`GET/PATCH/DELETE /admin/db/*`, chính sách cột/bảng, không SQL tự do, audit `DB_ROW_UPDATED`/`DB_ROW_DELETED`) và sơ đồ chỉ đọc trong chi tiết phiên. Ngoài phạm vi: cử chỉ chụm ngón để zoom.

**Đợt 10 (13/11, `8032d82`, `c87670a`, `d734f00`, `87b5277`, `5de4927`, `94a83bc`).** Lộ trình ngoài khung chat, nhiều runtime gia sư, sửa tab Môn học.
- Registry runtime gia sư `server/src/ai/tutor-runtime/` với `CLAUDE_CLI` và `CODEX_CLI` (`server/src/ai/codex-cli/`, mỗi lượt một `codex exec`, tiếp nối bằng `exec resume`). `ServerSetting.tutorRuntime` là mặc định cho cả server (migration `20261113100000_tutor_runtime`); mỗi phiên giữ runtime lúc bắt đầu, `respawn` dùng `session.runtime`.
- `/admin`: tab **Gia sư AI** (trước là "Claude Agent") có thẻ cho mỗi runtime: trạng thái, đăng nhập, đăng xuất, **Đặt làm mặc định** (runtime chưa ready bị từ chối 400). API `admin/runtimes*`; route `admin/claude*` cũ còn chạy như alias của `CLAUDE_CLI`. Mã lỗi `TUTOR_RUNTIME_NOT_READY`.
- App API: `GET /v1/ai/runtimes` thêm `tutor { runtime, label, status, optedIn }`; `GET /v1/tutor/sessions` nhận `courseId`, mỗi dòng có `runtime`, `weekId`, `weekTitle`, `plan { total, known, checked }`.
- App: màn `courses/new`, nhãn quay lại "Quay lại", lộ trình trên thẻ gia sư của tuần, khối "Lộ trình gia sư" ở màn môn học, màn toàn màn hình `tutor/plan/[sessionId]`, thẻ gia sư hiện nhãn runtime từ server.
- Antigravity (`agy` 1.0.13) bị loại: spike thất bại (đầu ra chỉ văn bản thuần, không khai báo MCP theo lần gọi, đăng nhập cần trình duyệt), không có adapter; chi tiết trong [kiến trúc](architecture.md).
- Ngoài phạm vi: người học tự chọn runtime, lộ trình bền vững qua nhiều phiên, sửa IPA ký personal team.

**Đợt 11 (19/11, nhánh `worktree-dot11-tutor-memory`).** Bốn lát:
- A, gia sư nhớ người học: `finish.assessment` bắt buộc (migration `20261119090000_tutor_assessment`), `learner-profile.ts`, prompt `05-review.md`, `end()` yêu cầu tổng kết, `TUTOR_END_GRACE_MS`; app hiện đánh giá trên thẻ tổng kết và mức hiểu ở "Lộ trình gia sư".
- B, sơ đồ dễ đọc: `layoutPlan` giống hệt ở server và client, cạnh kèm `path` đi qua khe, node 3 dòng kèm trạng thái chữ; danh sách khái quát.
- C, sơ đồ quan hệ DB: `GET /admin/db/schema`, view "Sơ đồ quan hệ" trong tab Dữ liệu.
- D, bài/chương: `CourseOrganization` (migration `20261119100000_course_chapters`), CRUD + sắp xếp chương, chuyển môn cũ, màn "Quản lý chương", SQLite v12.

**OCR server (17/11, nhánh `worktree-ocr-server-option`).** Chủ dự án sửa D-09: OCR là lựa chọn trong Cài đặt → AI provider, Apple Vision (mặc định) hoặc Claude Agent (server). `POST /v1/captures/ocr` (multipart `image`) chạy một lượt Claude CLI `haiku` không tool; `sendUser` nhận ảnh base64 (Codex từ chối ảnh); `ocrSource` thêm `CLAUDE_CLI`; client SQLite v11 dựng lại `capture_jobs` để mở `CHECK`. Không đổi Prisma schema.

**Đợt 12 (23/11, nhánh `worktree-dot12-capture-match`).** Khớp ảnh chụp với slide và bài tập, đo trước rồi sửa:
- 12a: `server/src/scripts/match-eval.ts` đọc bộ ca JSON (`server/test/fixtures/match-eval/`) và in top-1/top-3; ingest ghi log `deck.emptyTextPages`.
- 12b: khớp không phân biệt dấu (lấy điểm cao hơn giữa token gốc và token bỏ dấu, `đ` → `d`). Bộ mẫu: ca "đề bài in" 0,233 → 0,874, "OCR mất dấu" 0,264 → 0,617.
- 12c: tuần/chương cho điểm LOW thì xếp thêm slide READY của cả môn; ứng viên ngoài tuần có `outsideWeek`, `weekId`, `weekTitle`; `confirm` nhận slide của cùng môn.
- 12d: `Deck.kind` (`LECTURE`/`EXERCISE`, migration `20261123090000_deck_kind_slide_text_source`), `PATCH /decks/:deckId`, `deckKind` trên ứng viên, gia sư thấy tiêu đề "Bài tập".
- 12e: trang có dưới 15 ký tự lớp chữ được OCR bằng Tesseract (`TESSERACT_BIN`, gói `tesseract-ocr-vie` trong image), `Slide.textSource`.
- 12i: upload từ app lỗi "Unsupported FormDataPart implementation" vì Expo 57 thay `fetch` bằng `expo/fetch`, không nhận phần file `{ uri, name, type }`; nay gửi phần có `name`/`type`/`bytes()` (`client/src/api/upload-part.ts`, `client/src/platform/upload-file*.ts`), sửa cả upload deck lẫn ảnh OCR server. Server giải mã tên file `expo/fetch` mã hoá phần trăm (`deckFileName`). Thêm `DELETE /decks/:id` (chỉ READY/FAILED; capture đã gắn slide của deck về PENDING; xoá file MinIO theo thư mục deck), nút "Xoá tài liệu" và nút "Bỏ" cho mục tải lên lỗi trong hàng đợi trên máy.
- 12h: sửa/xoá môn trên app: `PATCH /courses/:id` nhận `title`, `code` (mã rỗng thì xoá); màn "Sửa môn học" (`client/app/courses/edit/[courseId].tsx`) mở từ link "Sửa hoặc xoá môn học" dưới tên môn; xoá gọi `DELETE /courses/:id` có sẵn rồi dọn cache môn trên máy.
- 12g: Tesseract chạy ở chế độ `tsv`, lấy độ tin cậy trung bình; dưới 50 cũng gọi Claude (đo: scan đọc được 74,8, scan mờ 27), Claude thay text rác dù ngắn hơn.
- 12f: Tesseract vẫn đọc dưới 15 ký tự thì gọi Claude CLI qua `ServerOcrService.readImage` (lõi tách ra từ `recognize`); `WorkerModule` nạp `ClaudeAgentModule` + `TutorRuntimeModule`; env `DECK_OCR_FALLBACK`; `textSource: CLAUDE_CLI`.
- Sửa test: ca "miss" của `match-eval.test.ts` va chạm sau khi bỏ dấu ("cây" ~ "tin cậy"), commit riêng `650832e`.

**Đợt 13 (29/11, nhánh `worktree-docs-roadmap-dot13-15`).** Khép vòng ôn (lộ trình Đợt 13–15 rà từ đọc mã ngày 25/11); chủ dự án chọn làm từng đợt.
- Server: `REJECT` nhận cả thẻ `ACCEPTED` (bỏ khỏi lịch ôn, giữ `CardReview`); `GET /cards` phân trang 500 theo `cursor` (thứ tự `createdAt`, `id` giảm dần). Test cũ ghim 409 được sửa công khai theo hành vi mới.
- Client SQLite v13: `card_review_log` (ghi cùng mỗi lượt ôn thẻ, giữ sau khi đẩy outbox, lấy sẵn từ outbox lúc nâng cấp, xoá khi đăng xuất) và `card_cache.slide_id`. Tiến độ gộp ảnh v1 và thẻ qua `summarizeProgress`; widget đếm cả thẻ.
- Màn ôn: hết lượt 10 thẻ thì báo "Còn N thẻ đến hạn" và "Ôn tiếp"; thẻ quên lần đầu quay lại cuối phiên để luyện (`domain/review-session.ts`), không ghi lượt ôn.
- Tab Card có "Nháp | Đã duyệt"; thẻ đã duyệt sửa được (giữ lịch) hoặc bỏ. Cache ôn tải đủ mọi trang (`collectPages`), trang lỗi thì giữ cache cũ. `SlideViewer` dùng ở màn ôn ("Xem slide nguồn"), màn môn học và môn được chia sẻ.

**Đợt 14 (29/11, nhánh `worktree-dot14-tutor-cards`).** Nối gia sư với thẻ:
- `finish` nhận `cards` (tối đa 5: `front`, `back`, `source` `slide:N`/`capture:N`, `quote`); `tutor/tutor-cards.ts` ghi thẻ `DRAFT` của tuần, kiểm trích dẫn với nguồn, bỏ mặt trước trùng; lỗi ghi thẻ không chặn việc kết thúc buổi. Sự kiện `ended` có `cards`; app báo số thẻ và mở tab Card; inbox gắn nhãn "Từ gia sư".
- `POST /slides/:slideId/cards/generate` (job `CARD_GENERATION` với `refId` là slide; Apple Intelligence → 409) và `POST /weeks/:weekId/cards` (thẻ tự viết, `ACCEPTED`). `CardGeneration` có `captureId` hoặc `slideId`. App: màn `cards/new`, nút trong viewer slide, "Học lại với gia sư" ở lượt luyện lại.
- Sửa test: hai test ghim payload `ended` thêm `cards: 0`; fake của test `generations` không còn trả ảnh chụp cho id slide.

**Đợt 15 (29/11, cùng nhánh).** Ôn thi:
- `Course.examDate` (migration `20261129090000_course_exam_date`), đặt/xoá qua `PATCH /courses/:id`, trả kèm môn và `week.course` của thẻ; lượt ôn nhận bước tới 10.
- App: lịch giãn (`cardInterval`, tự tin 4–5), SQLite v14 (bỏ giới hạn bước 0–3, thêm `course_id`, `course_exam_date` vào `card_cache`), màn ôn lọc theo môn, dòng ngày thi và số thẻ chưa vững (`domain/exam.ts`), "Ôn trước hạn để luyện thi" (không ghi), ô ngày thi ở "Sửa môn học".

**Đợt 16 (29/11, cùng nhánh).** Ảnh không phụ thuộc địa chỉ server:
- Nguyên nhân lỗi khi thử bằng IP: stack local ký ảnh bằng `S3_PUBLIC_ENDPOINT=http://localhost:19000`, nên iPhone gọi API bằng IP vẫn nhận ảnh trỏ về localhost; IP LAN của Mac đổi theo mạng nên URL đóng trong IPA hay hỏng; HTTP tới tên `.ts.net` bị ATS chặn.
- `GET /v1/media?k&e&s` (`storage/media.controller.ts`, `media-url.ts`) stream ảnh từ MinIO; `StorageService.signedGetUrl` trả liên kết này trên địa chỉ người gọi (`common/request-base.ts`, AsyncLocalStorage). App gắn lại gốc liên kết theo địa chỉ máy chủ (`api/media-url.ts` trong `apiRequest`), và màn kiểm tra kết nối báo khi HTTP tới tên miền đầy đủ bị iOS chặn (`httpBlockedHint`).
- `scripts/tailscale-https.sh` bật/tắt `tailscale serve` cho API; bỏ `S3_PUBLIC_ENDPOINT` khỏi compose local.

**Đợt 17 (05/12, cùng nhánh, chỉ client).** Thiết lập lần đầu và tab Hôm nay (kiến trúc: [architecture](architecture.md) §2.5a):
- Cổng mở app theo cờ thiết bị `onboarding.completed`; 5 bước `/welcome` (chọn nhánh, địa chỉ + kiểm tra kết nối có lời khuyên Tailscale/HTTP/Wi-Fi) → `/login` → `/setup-ai` → `/courses/new?onboarding=1` → Hôm nay; Cài đặt → "Xem lại hướng dẫn bắt đầu".
- Tab Hôm nay (tab đầu; tab: Hôm nay · Môn học · Chụp · Card · Ôn tập — "Card" đổi thành "Thẻ ôn" ở Đợt 19): "Việc tiếp theo", "Bắt đầu (n/5)", lịch tháng có nút tháng trước/sau, 4 số liệu; Tiến độ cũ thành `/progress` ("Xem thêm số liệu"), sau đó được thay bằng `/performance` ở Đợt 20.
- Token `theme/tokens.ts` cho màn mới; SQL Hôm nay test trên `node:sqlite`.

**Đợt 18 (05/12, cùng nhánh).** Gộp cấu hình AI: màn `/ai` (Soạn thẻ ôn, Đọc chữ trong ảnh, Gia sư AI), OCR máy chủ không cần bật gia sư, `GET /me/ai-provider` trả `systemAvailable`; `/ai-provider` thành "Chi tiết soạn thẻ".

**Đợt 19 (05/12, cùng nhánh, chỉ client).** Sửa nhanh theo ui-ux-pro-max: 9 vùng chạm lên 44pt, 8 ký tự làm icon ("✓", "›", "⚙︎", "✕") đổi sang `Icon`, chữ 11–12pt lên 13pt, nhãn trợ năng cho ô nhập ở đăng nhập và gia sư, tab "Card" → "Thẻ ôn", "Dev mode" → "Máy chủ", Cài đặt đưa liên kết lên đầu. Còn lại cho đợt token: 112 cỡ chữ viết thẳng, bo góc/khoảng cách chưa dùng `theme/tokens.ts`, 65 `Alert.alert` có thể thay bằng lỗi tại chỗ.

**Đợt 20 (05/12, nhánh `worktree-dot20-performance-admin`, chỉ client).** Màn "Hiệu suất học" `/performance` (thay `/progress`): chọn Tất cả/từng môn; độ thuộc (mới/đang học/vững), sẵn sàng thi, tỉ lệ nhớ 8 tuần, tự đánh giá đúng, 5 thẻ hay quên trong 30 ngày, tóm tắt gia sư của môn (mức hiểu qua các buổi, điểm cần ôn, % lộ trình) lấy từ `listTutorSessions`. Màn môn học có nút "Hiệu suất môn này".

**Đợt 21 (05/12, cùng nhánh).** Web quản trị: `GET /admin/users`, `/admin/usage`, `/admin/audit` (mới, `admin-activity.service.ts`), `GET /admin/tutor/sessions` phân trang + lọc trạng thái. Web: tab Người dùng và Nhật ký mới, Tổng quan có "Quyền thành viên" + "Chi phí gia sư", tab thật (`role=tablist`), thông báo `role=status/alert` không bị xoá sau thao tác, hàng bảng mở bằng Enter/Space, sắp xếp bằng nút + `aria-sort`, nhãn cho ô nhập, chữ 16px, nút ≥44px, `:focus-visible`, bảng cuộn trong khung trên điện thoại, nhãn tiếng Việt cho trạng thái/giai đoạn/hành động, hash giữ phiên đang xem (`#tutor/<id>`). Còn lại: cột "Hành động" ở Nhật ký hẹp trên điện thoại; trang `/status` vẫn tách riêng.

**Dọn tài liệu (05/12).** Xoá `docs/features.md`, `docs/progress.md` (bản tóm tắt 13/11, chỉ còn trên `v2`), `docs/roadmap.md` (Đợt 13–15 đã xong) và `docs/superpowers/` (spec/kế hoạch Đợt 17–18 đã triển khai; còn trong git); rút gọn mục 1 của file này; sửa chỗ lỗi thời trong `architecture.md`, `development.md`, `deployment.md`; gỡ dấu xung đột gộp trong `README.md`.

## 5. Lỗi đã biết

- `src/ai/codex-cli/codex.test.ts` "does not run the turn timer while a tool waits for the learner" đôi khi đỏ khi máy đang tải nặng (23/11: đỏ 1 lần trong lượt chạy toàn bộ, pass 3/3 khi chạy riêng; code Codex không đổi trong Đợt 12). 05/12 (load ~8): đỏ ở cả 3 lượt chạy toàn bộ, chạy riêng đỏ 1/3; giới hạn lượt 300 ms ngắn hơn thời gian khởi động CLI giả khi máy bận. Test dựa vào thời gian thật (trước đây ghi là M14).
- Simulator 23/11: app bị đăng xuất sau khi bị `simctl terminate` lúc đang chạy; nghi refresh token đã xoay trên server mà app chưa lưu. Chưa tái hiện có chủ đích.

Rà soát code 31/10/2026 (K1–K13, Đợt 0) và 01/11/2026 (K14–K16). Các lỗi K1, K5–K12, K14, K15 đã sửa và có test; còn mở các mục chờ UAT thiết bị:

| Mã | Mô tả | Trạng thái |
|---|---|---|
| K2 | Auth gate khi logout/refresh lỗi | Đã sửa, chờ UAT thiết bị |
| K3 | Xoá cache theo tài khoản | Đã sửa, chờ UAT thiết bị |
| K4 | File picker copy vào `documentDirectory/deck-uploads/` | Đã sửa, chờ UAT thiết bị |
| K13 | Thumbnail `<Image uri>`: từ Đợt 16 ảnh đi qua `GET /v1/media` (liên kết ký HMAC trên chính địa chỉ máy chủ app đang gọi), không còn phụ thuộc `S3_PUBLIC_ENDPOINT` | Chờ UAT iPhone thật |
| K16 | Xác nhận Capture offline qua outbox | Đã sửa, chờ UAT thiết bị |

Lỗi nhỏ của Đợt 7 đang hoãn (chưa thấy xảy ra):
- M1 `end()` lúc đang spawn có thể để tiến trình con sống tới hết thời gian chờ.
- M2 bridge MCP rò rỉ nếu ghi file tạm hoặc spawn lỗi.
- M3 map `lives`/`answerLocks` không dọn khi buổi đóng.
- M4 slide quá dài làm dừng đóng gói ngữ cảnh.
- M5 `slide:N` có thể lệch sau respawn nếu deck đổi.
- M7 chuyển `IDLE` không phát SSE.
- M8 env tiến trình con thiếu `TMPDIR`/`SSL_CERT_FILE`/`NODE_EXTRA_CA_CERTS`.
- M10 throttle `/ai/runtimes` chặn cả lần đọc không refresh.
- M11 câu trả lời vào kết nối MCP đã chết không có đường dự phòng.
- M12 idempotency của câu trả lời so sánh bằng `JSON.stringify`.
- M13 (17/11) chạy API ngoài Docker trên macOS: `buildChildEnv` bỏ `USER` nên Claude CLI không đọc được đăng nhập trong Keychain ("Not logged in"); readiness báo `not-authenticated` dù `claude` trên máy đã đăng nhập. Trong Docker (Linux, `~/.claude`) không bị. Chưa sửa.
- M15 (19/11) màn chi tiết ảnh chụp vẫn ghi "Chưa có slide nào trong tuần…" với môn theo chương (chỉ là chữ).
