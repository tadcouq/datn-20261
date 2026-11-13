# StudySnap — trạng thái sẵn sàng MVP

Cập nhật gần nhất: **13/11/2026**, nhánh `dot10-tutor-runtimes` (xếp chồng trên `dot9-tutor-roadmap`, rồi `v2-ai-test`; hai nhánh sau chưa push).

## Tóm tắt hiện trạng

StudySnap **chưa nghiệm thu là MVP iPhone-first hoàn chỉnh** theo vòng: đăng nhập → Course/Week → PDF/PPTX → Capture/OCR → xác nhận slide → Card AI nháp → duyệt → ôn tập. Mọi lát cắt đều đã có code và test tự động; phần còn thiếu chủ yếu là UAT trên thiết bị và thử với dịch vụ thật.

**Đã có code và test**
- Auth bắt buộc, Course/Week theo ba loại môn (`TUTOR_FREE`, `PHOTO_NOTES`, `FULL`), Deck ingest (PDF/PPTX), Slide, Capture luôn gắn môn + Apple Vision OCR + xác nhận slide.
- Card AI nháp với BYOK (Anthropic, OpenAI, OpenAI-compatible, Gemini, DeepSeek) và Apple Intelligence (`APPLE_ON_DEVICE`, `APPLE_PCC`); ôn Card offline-first (SQLite + outbox).
- Gia sư AI tự host qua CLI (Claude, Codex), có pha PROBE → PREFS → PLAN → TEACH → DONE, lộ trình dạng sơ đồ node (màn gia sư, thẻ tuần, màn môn học, màn toàn màn hình), quyền hai tầng, runtime mặc định chọn trong `/admin`.
- Chia sẻ môn học chỉ đọc trong server; trang `/admin` (Tổng quan, Gia sư AI, Phiên gia sư, Dữ liệu) và `/status`.
- Nhóm, mã mời, chia sẻ ảnh và báo cáo vi phạm đã gỡ (Đợt 8.2). Baseline v1 (Photo v1, progress, nhắc ôn) vẫn chạy song song; ảnh cũ xem ở Cài đặt → Thư viện ảnh cũ.

**Test tự động (13/11/2026):** server 328, client 126; `pnpm test` và `pnpm typecheck` ở gốc repo đều pass.

**Đã kiểm chứng khi chạy thật (13/11/2026):** Docker rebuild (Claude CLI 2.1.311, codex-cli 0.163.0 trong image); migration tới `20261113100000_tutor_runtime` trên Postgres local; API admin DB và `admin/runtimes*` qua HTTP; simulator iPhone 17 (iOS 27.2, Xcode 27.2): tab Môn học, màn tạo môn, nhãn "Quay lại", lộ trình toàn màn hình, khối lộ trình trên màn môn học, nhãn runtime trên thẻ gia sư, lộ trình ghim trong chat; `StudySnap-unsigned.ipa` đã đóng gói lại. Trước đó: smoke API Đợt 3–8 trên Docker local, buổi gia sư thật với Claude (Đợt 7).

**Chưa kiểm chứng**
- Đăng nhập Codex từ `/admin` (device-auth chưa chạy thật) và một buổi học thật trên Codex.
- Sơ đồ thu nhỏ trên thẻ gia sư của tuần chưa thấy trên simulator.
- Tab "Gia sư AI" và "Dữ liệu" của `/admin` cùng sơ đồ trong chi tiết phiên chưa mở trên trình duyệt.
- Pha PREFS và việc `finish` bị chặn với Claude thật.
- `redocly lint` cho `contracts/openapi.yaml` (không có `@redocly/cli` trong repo; YAML parse được).
- UAT thiết bị: camera, Vision OCR, offline, thumbnail (K13), ôn Card, Apple Intelligence; thử key thật của 4 provider; PCC chờ entitlement Apple; deck/slide chia sẻ với dữ liệu thật; nâng cấp SQLite v9 → v10 trên DB có dữ liệu; sinh thẻ `PHOTO_NOTES` đầu-cuối.
- IPA ký bằng personal team không dựng được từ `expo prebuild` mới (Push + App Group không hỗ trợ trên personal team); bản trong `../studysnap-ipa/` có từ 09/11. `client/ios` là thư mục sinh ra, không nằm trong git: `npx expo prebuild --platform ios`.

**Bước tiếp theo cho chủ dự án**
1. Build lại image `api` và `deck-worker` sau mỗi lần kéo code (xem `docs/deployment.md`) và build lại app.
2. Đăng nhập Codex trong `/admin` rồi chạy một buổi học trên Codex; chạy lại một buổi Claude để chắc không hồi quy. Muốn dùng Codex trên production thì bổ sung `CODEX_*`, `OPENAI_API_KEY` và volume `codex_home` vào `deploy/docker-compose.production.yml` (hiện mới có ở `docker-compose.yml` local).
3. Mở `/admin` trên trình duyệt, kiểm tra các tab Gia sư AI, Dữ liệu và sơ đồ phiên.
4. Duyệt các giả định thiết kế còn chờ: mục 6 của spec Đợt 8 (bảy giả định), mục 9 của spec Đợt 9 (sáu giả định: trần 16 node, chặn `finish`, admin không xoá User, node/event/audit chỉ đọc, phiên cũ không buộc qua PREFS, zoom bằng nút), và việc runtime mặc định là lựa chọn cho cả server.
5. Chạy `redocly lint`; sửa ba chuỗi "ảnh chụp slide" còn sai với môn `PHOTO_NOTES`.
6. UAT thiết bị theo mục "Gate tiếp theo".

Nếu mở gia sư cho thành viên, dùng API key (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`) thay cho đăng nhập gói cá nhân (cảnh báo ở `docs/deployment.md`).

## Quyết định phạm vi

| Chủ đề | Quyết định |
|---|---|
| OCR Capture | Chỉ Apple Vision on-device. Server chỉ nhận OCR text; không server OCR fallback, không upload ảnh Capture. |
| AI provider | Người dùng chọn provider bằng key riêng; có provider hệ thống mặc định. Bắt buộc mã hoá key và SSRF guard. |
| Đăng nhập provider | Claude và Gemini giữ API key (Anthropic cấm app bên thứ ba dùng OAuth/hạn mức gói Claude; Google không có OAuth tính vào gói AI). OpenAI "Sign in with ChatGPT" cần client ID `oaiapp_…` của OpenAI, chưa code. |
| Xác nhận slide | Không tự gắn; luôn chọn slide hoặc `NONE`; tối đa 4 ứng viên. |
| Runtime gia sư | Claude CLI và Codex CLI. Antigravity (`agy`) không hỗ trợ, xem `docs/antigravity-runtime-spike.md`. |
| Hoãn post-MVP | iOS Share Extension, migration Photo v1 sang Card, OCR trang PDF scan, Highlight/StudyNote, Course Pack, Android, fallback chain provider. |
| Quality gate | Mục tiêu đo và báo cáo trên dataset nhỏ, không chặn phát triển. |
| Tách repo | Giữ monorepo tới khi bảo vệ xong. Nếu tách: chốt OpenAPI làm nguồn sự thật, viết lại `server/Dockerfile` và compose/`deploy/`/`scripts/`, tách CI bằng `git filter-repo`. |

## Lỗi đã biết và đã xử lý

Rà soát code 31/10/2026 (K1–K13, Đợt 0) và 01/11/2026 (K14–K16); mỗi lỗi có test tự động, trừ các mục chỉ kiểm chứng được trên thiết bị.

- Đã sửa và có test: K1 trạng thái Deck SQLite, K5 chạy chồng queue, K6 slide theo Deck, K7 cache Course, K8 Week hiện tại theo `Asia/Ho_Chi_Minh`, K9 job treo `RUNNING`, K10 profile `soffice` riêng mỗi job, K11 `/health/ready` kiểm Postgres/Redis/MinIO, K12 xoá object khi xoá tài khoản, K14 401 không còn chặn job vĩnh viễn, K15 `POST /decks/{id}/retry` và nút "Thử lại".
- Đã sửa, chờ UAT thiết bị: K2 auth gate khi logout/refresh lỗi, K3 xoá cache theo tài khoản, K4 file picker copy vào `documentDirectory/deck-uploads/`, K16 xác nhận Capture offline qua outbox.
- K13 (thumbnail `<Image uri>`): không đổi code. `thumbnailUrl` là presigned URL ký bằng `S3_PUBLIC_ENDPOINT`, endpoint này phải truy cập được từ thiết bị (production `https://${MEDIA_DOMAIN}`, local dùng IP LAN, không dùng `localhost`). Chờ UAT.

## Trạng thái theo lát cắt

| Phạm vi | Còn thiếu trước nghiệm thu |
|---|---|
| Auth bắt buộc (đăng nhập/đăng ký, Cài đặt trước đăng nhập, Dev mode đổi URL API) | UAT login/đăng ký/logout/đổi tài khoản trên thiết bị |
| Vận hành server (`scripts/setup-server.sh`, `/status`) | Chạy thử `production` trên VPS Linux thật với domain |
| Course/Week | Integration test với API thật |
| PDF/PPTX picker + Deck ingest worker | App-kill/restart/offline UAT; PPTX, failure fixtures, đo 30 trang |
| Slide browser | UAT thumbnail trên thiết bị (K13); viewer |
| Capture + OCR Apple Vision (`client/modules/vision-ocr`) + xác nhận | Build dev client; UAT kill app/offline ≥5 lần; đo OCR ảnh rõ/mờ/loá; top-1/top-3 trên ~20 ảnh |
| AI provider (BYOK) | Thử key thật cho Anthropic/OpenAI/OpenAI-compatible/Gemini/DeepSeek |
| Card AI nháp + Draft inbox | UAT; đo tỉ lệ thẻ được Accept; hiện ảnh Slide/Capture trong inbox |
| Ôn Card (`GET /cards/due`, `POST /reviews/sync`) | UAT offline → online; ôn trên 2 máy cùng tài khoản |
| Gia sư AI, `/admin` | Xem "Chưa kiểm chứng" ở đầu tài liệu |

## Các đợt

Mỗi đợt có spec/plan trong `docs/superpowers/` khi cần; `git log` giữ commit chi tiết. Từ Đợt 3, app được thử trên iOS Simulator (Release), không cài iPhone; IPA vẫn đóng gói vào `../studysnap-ipa/`.

**Đợt 0–2 (31/10/2026).** Sửa K1–K13; Course/Week/Deck/Slide; Captures API, Vision OCR, màn xác nhận slide; compose profile `app` (API + deck-worker), `/status`, `scripts/setup-server.sh`, màn đăng nhập có Cài đặt trước đăng nhập.

**Đợt 3 (01/11).** Card AI + BYOK: `LlmPort` + adapter, key AES-256-GCM write-only, SSRF guard, processor `CARD_GENERATION` (1–3 thẻ, `sourceQuote`, `SUSPECT`), Draft inbox, màn Cài đặt AI provider. K14–K16 sửa cùng ngày. UI: tab bar 5 tab SF Symbols, bộ component `client/src/components/ui/`. Việc để lại cho đợt đánh bóng: các màn cũ còn style viết thẳng, thư viện cũ chưa căn safe area dưới.

**Đợt 4 (01/11).** Ôn Card: `reviews/sync` kiểm `reviewedAt`/`nextReviewAt`, client tính lịch trên máy và gửi kèm. Giới hạn: event chưa sync mất khi logout, cache tối đa 500 thẻ `ACCEPTED`, mỗi phiên tối đa 10 mục, `GET /cards/due` chưa dùng trong app (để dành widget/nhắc ôn). Dev mode có nút "Đưa thẻ về đến hạn".

**Đợt 5 (01/11).** Apple Intelligence on-device: provider `APPLE_ON_DEVICE`; confirm Capture tạo job `runsOnDevice`, iPhone đọc `GET /captures/:id/card-source`, sinh bằng guided generation rồi `POST /captures/:id/cards/drafts`; server vẫn `finalizeCards`. Giới hạn: context 4K token nên nguồn cắt ~4000 ký tự, chỉ sinh khi app mở, tiếng Việt từ iOS 26.1.

**Đợt 6 (03/11).** `APPLE_PCC` (nguồn ~16.000 ký tự, mã lỗi `APPLE_PCC_QUOTA`/`APPLE_PCC_UNAVAILABLE`) và `DEEPSEEK` (BYOK, host cố định). Điều kiện PCC của Apple: App Store Small Business Program, managed entitlement PCC (xin qua form, rồi bật capability cho App ID `app.studysnap.mobile`, thêm entitlement qua config plugin, tạo lại provisioning profile). Xcode 27.2: plugin `client/plugins/with-scene-lifecycle.js` chuyển sang UIScene life cycle mà iOS 27 bắt buộc. Chưa kiểm được trạng thái chip Apple trên iOS 27.2 có đăng nhập.

**Đợt 7 (08–09/11).** Gia sư AI qua Claude Code CLI + `/admin`. Mỗi buổi một tiến trình `claude -p` stream-json; tool gia sư đi qua MCP loopback; lịch sử ở `tutor_events`, tiến trình chết thì mở lại và phát lại. Token/chi phí tính theo `total_cost_usd` của CLI. App: thẻ Gia sư AI, màn `tutor/[sessionId]` đọc SSE kèm `Last-Event-ID`. Đã smoke với Claude thật (đủ các pha, nối lại SSE) và xem trên simulator qua deep link. Lỗi nhỏ còn hoãn (chưa thấy xảy ra): `end()` lúc đang spawn có thể để tiến trình con sống tới hết thời gian chờ (M1); bridge MCP rò rỉ nếu ghi file tạm hoặc spawn lỗi (M2); map `lives`/`answerLocks` không dọn khi buổi đóng (M3); slide quá dài làm dừng đóng gói ngữ cảnh (M4); `slide:N` có thể lệch sau respawn nếu deck đổi (M5); chuyển `IDLE` không phát SSE (M7); env tiến trình con thiếu `TMPDIR`/`SSL_CERT_FILE`/`NODE_EXTRA_CA_CERTS` (M8); throttle `/ai/runtimes` chặn cả lần đọc không refresh (M10); câu trả lời vào kết nối MCP đã chết không có đường dự phòng (M11); idempotency của câu trả lời so sánh bằng `JSON.stringify` (M12).

**Đợt 8 (12–13/11).** Tính năng theo phạm vi server (spec `2026-11-12-server-scoped-features-design.md`).
- 8.1 quyền gia sư hai tầng: tắt mặc định (`CLAUDE_AGENT_ENABLED`); admin luôn dùng được; thành viên cần công tắc của host trong `/admin` (`server_settings`) và tự bật trong Cài đặt (`PUT /v1/me/tutor`). Lỗi 403 `TUTOR_NOT_OFFERED` / `TUTOR_NOT_ENABLED`.
- 8.2 gỡ nhóm, mã mời, chia sẻ ảnh, báo cáo (migration `20261112100000_remove_groups_shares`); object cũ dưới `groups/` dọn một lần bằng script (xem `docs/deployment.md`).
- 8.3 loại môn `CourseMode` (`FULL`, `PHOTO_NOTES`, `TUTOR_FREE`; migration `20261112110000_course_mode`): mode không đổi được; 409 `COURSE_MODE_UNSUPPORTED` khi upload deck vào môn không phải `FULL` hoặc tạo capture trong `TUTOR_FREE`; capture `PHOTO_NOTES` là `NONE` ngay. Tab Chụp chỉ còn luồng gắn môn; SQLite v10.
- 8.4 chia sẻ môn trong server (migration `20261112120000_course_sharing`): `PATCH /courses/:courseId`, module `shared` chỉ đọc, công tắc tổng trong `/admin`.
- Đã kiểm chứng: smoke API trên Docker local (migration, mode, capture, quyền gia sư, chia sẻ, xoá tài khoản), migration SQLite v1–v10 trên DB trống; app Release mở được trên simulator iPhone 17 (tab Chụp, 5 tab). Chưa kiểm chứng: giao diện ba mode, màn môn được chia sẻ, công tắc `/admin` trên trình duyệt, nâng cấp SQLite v9 → v10 có dữ liệu, sinh thẻ `PHOTO_NOTES` đầu-cuối, một buổi gia sư trọn vẹn trong `TUTOR_FREE`/`PHOTO_NOTES`. Còn mở: ba chuỗi "ảnh chụp slide" sai với môn `PHOTO_NOTES`; `/admin` không hiện phiên bản server.

**Đợt 9 (13/11).** Pha `PREFS` giữa `PROBE` và `PLAN` (`ask_pref` tối đa 4 lần, `prefs_done`, `plan_init` bị từ chối khi chưa có điều kiện); lộ trình tối đa 16 node với `summary`, `quizTarget` (1–3), `quizAsked`, `finish` bị chặn khi còn node chưa kiểm tra trừ khi `early: true` (migration `20261113090000_tutor_prefs_roadmap`, phiên cũ nhận `preferences = '{}'`). App: `PlanGraph.tsx` (`react-native-svg`, native: phải build lại app), bố cục là hàm thuần `layoutPlan` ở cả client và server. `/admin`: tab **Dữ liệu** (`GET/PATCH/DELETE /admin/db/*`, chính sách cột/bảng, không SQL tự do, audit `DB_ROW_UPDATED`/`DB_ROW_DELETED`) và sơ đồ chỉ đọc trong chi tiết phiên. Đã kiểm chứng ở Đợt 10: Docker build, migration trên Postgres local, API admin DB. Chưa kiểm chứng: tab Dữ liệu và sơ đồ phiên trên trình duyệt, PREFS với Claude thật, `redocly lint`; sáu giả định ở mục 9 của spec đang chờ chủ dự án.

**Đợt 10 (13/11).** Spec `2026-11-13-tutor-runtimes-roadmap-surfaces-design.md`.
- Registry runtime gia sư `server/src/ai/tutor-runtime/` với `CLAUDE_CLI` và `CODEX_CLI` (`server/src/ai/codex-cli/`, mỗi lượt một `codex exec`, tiếp nối bằng `exec resume`). `ServerSetting.tutorRuntime` là mặc định cho cả server (migration `20261113100000_tutor_runtime`); mỗi phiên giữ runtime lúc bắt đầu.
- `/admin`: tab **Gia sư AI** (trước là "Claude Agent") có thẻ cho mỗi runtime: trạng thái, đăng nhập, đăng xuất, **Đặt làm mặc định** (runtime chưa ready bị từ chối 400). API `admin/runtimes*`; route `admin/claude*` cũ còn chạy như alias của `CLAUDE_CLI`.
- App API: `GET /v1/ai/runtimes` thêm `tutor { runtime, label, status, optedIn }`; `GET /v1/tutor/sessions` nhận `courseId`, mỗi dòng có `runtime`, `weekId`, `weekTitle`, `plan { total, known, checked }`.
- App: màn `courses/new`, nhãn quay lại "Quay lại", lộ trình trên thẻ gia sư của tuần, khối "Lộ trình gia sư" ở màn môn học, màn toàn màn hình `tutor/plan/[sessionId]`, thẻ gia sư hiện nhãn runtime từ server.
- Antigravity (`agy` 1.0.13): spike thất bại, không có adapter.
- Đã kiểm chứng và chưa kiểm chứng: xem "Tóm tắt hiện trạng" ở đầu tài liệu.

## Gate tiếp theo

- UAT K2/K3/K4/K13 và luồng Course → Week → upload PDF/PPTX → READY → thumbnail trên API local thật.
- UAT Capture/Vision OCR/xác nhận trên dev build iPhone; thử key thật cho các provider; UAT ôn Card offline → online.
- Apple Intelligence: UAT trên iPhone iOS 26.1+ (on-device) và iOS 27 (PCC khi có entitlement); đo tỉ lệ Accept so với provider ngoài; UAT deep link/thông báo sau UIScene.
- Gia sư: UAT một buổi trọn vẹn (tới `finish`) trên app, cả khi mất mạng và khi app vào nền; đo chất lượng giảng và trích dẫn slide; xử lý các lỗi nhỏ hoãn của Đợt 7.
- Đợt 8–10: các mục "Chưa kiểm chứng" ở trên.
- UAT ít nhất một iPhone cũ và một iPhone mới; dark mode, VoiceOver, màn hình nhỏ.
- Đo ingest 30 trang, matching top-1/top-3 và chất lượng Card theo rubric trong `trace.md`.

## Tài liệu nguồn

- [Đặc tả v2](studysnap-v2-solution-spec.md)
- [Kế hoạch triển khai iPhone-first](iphone-first-mvp-implementation-steps.md)
- [Migration guide](studysnap-v2-repo-migration-guide.md)
- [Ma trận truy vết](trace.md)
- [Tổng quan baseline v1](legacy-v1-notes.md)
