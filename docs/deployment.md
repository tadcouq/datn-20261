# StudySnap — triển khai server (local LAN và production)

Cập nhật 31/10/2026. Hai cách chạy dùng chung một image `server/Dockerfile` (API và
deck-worker). Image đã cài sẵn LibreOffice Impress, Poppler (`pdfinfo`, `pdftoppm`,
`pdftotext`) và font DejaVu/Liberation; bước build **dừng với lỗi** nếu thiếu một
trong các công cụ này, nên không có trường hợp server chạy mà upload tài liệu mới
phát hiện thiếu tool.

## 1. Chọn cách chạy

| | Local LAN (thử trên iPhone cùng Wi-Fi) | Production (domain thật) |
|---|---|---|
| Lệnh | `scripts/setup-server.sh local` | `scripts/setup-server.sh production` |
| Compose | `docker-compose.yml`, profile `app` | `deploy/docker-compose.production.yml` |
| URL API cho app | `http://<IP-LAN>:3000/v1` | `https://<API_DOMAIN>/v1` |
| Ảnh/thumbnail (presigned) | `http://<IP-LAN>:19000` | `https://<MEDIA_DOMAIN>` |
| TLS | Không | Caddy tự lấy chứng chỉ Let's Encrypt |
| Secret | Cố định, chỉ cho local | Script sinh bằng `openssl rand`, ghi `deploy/.env.production` (mode 600, git-ignored) |
| Tài khoản test | `owner@studysnap.local` / `StudySnapDev123!` (seed) | Không seed; người dùng tự đăng ký trong app |
| Trang trạng thái | `http://<IP-LAN>:3000/status` (mở) | `https://<API_DOMAIN>/status?token=<STATUS_PAGE_TOKEN>` |
| Trang quản trị | `http://<IP-LAN>:3000/admin` | `https://<API_DOMAIN>/admin` (đăng nhập bằng email trong `ADMIN_EMAILS`) |

`localhost` chỉ dùng được cho Simulator trên cùng máy Mac. iPhone thật phải dùng IP
LAN (local) hoặc domain (production), vì presigned URL của thumbnail được ký bằng
`S3_PUBLIC_ENDPOINT`.

## 2. Production trên Linux

Yêu cầu: máy Linux có cổng 80/443 mở, DNS `A`/`AAAA` của `API_DOMAIN` và
`MEDIA_DOMAIN` trỏ về máy.

```bash
git clone <repo> studysnap && cd studysnap
scripts/setup-server.sh production
```

Script sẽ:

1. Cài Docker Engine và compose plugin nếu chưa có. Script hỏi trước khi chạy `get.docker.com`.
2. Hỏi domain và email admin, sinh mật khẩu Postgres/MinIO, JWT secret, `STATUS_PAGE_TOKEN`.
3. `docker compose up -d --build`, gồm build image có LibreOffice và Poppler, chạy `prisma migrate deploy`.
4. Chờ `/v1/health/ready` trong container, thử HTTPS công khai, rồi in URL API và trang trạng thái.

Chạy lại script thì file `.env.production` cũ được giữ nguyên. Lệnh này cũng dùng để
cập nhật sau khi `git pull`. Sao lưu file env cùng bản backup (`deploy/backup.sh`):
mất file này thì không đọc lại được dữ liệu MinIO/Postgres.

Không dùng script thì làm thủ công: `cp deploy/.env.production.example
deploy/.env.production`, điền giá trị, rồi chạy lệnh compose trong README.

### Nâng cấp lên Đợt 8: build lại image

Đợt 8 thêm bốn migration (`20261112090000_tutor_access`, `20261112100000_remove_groups_shares`,
`20261112110000_course_mode`, `20261112120000_course_sharing`). Sau khi `git pull`, build lại
image `api` và `deck-worker` để `prisma migrate deploy` chạy trước khi dùng bản app mới; container
còn chạy image cũ thì API thiếu cột/bảng mới và app báo lỗi thao tác database. Local:
`docker compose --profile app up -d --build`. Production: chạy lại lệnh compose
trong README (có `--build`).

### Nâng cấp qua bản gỡ nhóm/chia sẻ ảnh (Đợt 8.2)

Migration `20261112100000_remove_groups_shares` xoá các bảng nhóm, mã mời, ảnh chia sẻ
và báo cáo. Ảnh chia sẻ cũ vẫn nằm trong MinIO dưới prefix `groups/` và không còn bảng
nào trỏ tới. Chạy **một lần** khi nâng cấp để xoá chúng:

```bash
# Production (image đã build, dùng env của container)
docker compose --env-file deploy/.env.production -f deploy/docker-compose.production.yml \
  exec -w /app/server server node dist/scripts/cleanup-group-shares.js
# Local LAN
docker compose exec -w /app/server api node dist/scripts/cleanup-group-shares.js
# Ngoài Docker, đọc server/.env
pnpm --filter @studysnap/server run cleanup:group-shares
```

Lệnh in số object đã xoá. Lệnh chỉ đọc cấu hình storage, không đọc database, nên chạy
trước hay sau migration đều được, và chạy lại an toàn (lần sau in `Removed 0`). Tài liệu
và ảnh của tài khoản nằm dưới `users/<id>/`, không bị đụng tới.

## 3. Worker chạy ngoài Docker

```bash
scripts/setup-server.sh native   # hoặc: sh scripts/install-deck-tools.sh
```

Script hỗ trợ apt (Debian/Ubuntu), dnf (Fedora/RHEL), apk (Alpine) và brew (macOS),
sau đó in version từng tool. Trên macOS cần đặt
`LIBREOFFICE_BIN=/Applications/LibreOffice.app/Contents/MacOS/soffice` trong `server/.env`.

## 4. Trang trạng thái `/status`

Route nằm ngoài prefix `/v1`: `GET /status` (HTML, tự làm mới 10 giây, hỗ trợ dark
mode) và `GET /status.json`. Trang hiển thị:

- PostgreSQL, Redis, MinIO kèm độ trễ.
- Từng deck-worker còn sống (heartbeat Redis, TTL 60 giây) kèm version LibreOffice và Poppler mà worker tự kiểm tra lúc khởi động.
- Số job BullMQ, migration mới nhất, số lượng user/course/capture, deck và job theo trạng thái.
- Cấu hình công khai (media endpoint, giới hạn upload).

`overall` có ba mức:
- `down`: mất database.
- `degraded`: mất Redis hoặc MinIO, không có worker, hoặc worker thiếu tool.
- `ok`: không gặp trường hợp nào ở trên.

Bảo vệ:
- Đặt `STATUS_PAGE_TOKEN` (≥16 ký tự) thì bắt buộc gửi `?token=` hoặc `Authorization: Bearer`.
- Production không đặt token thì route trả 404.
- Môi trường development không có token thì trang mở.

Trang không đọc Docker socket. Trạng thái "container" được suy ra từ kết nối dịch vụ
và heartbeat, nên không cấp quyền root trên host cho API.

### Phiên bản app

Cài đặt của app hiện dòng **Phiên bản** dạng `năm.tháng.ngày.mã_commit` (ví dụ `2026.11.12.c0ae6ba`),
lấy từ commit đang build qua `client/app.config.js`. Build ngoài repo thì đặt biến
`STUDYSNAP_BUILD_VERSION`; không có thì hiện `dev`.

### Trang quản trị `/admin`

Trang này do container `api` (local) hoặc `server` (production) phục vụ sẵn, không cần bật thêm gì:
`scripts/setup-server.sh local` hoặc `production` in ra địa chỉ `/admin` khi chạy xong.

Trang web tĩnh (không framework, không bước build), nằm ngoài prefix `/v1`. Đăng nhập bằng
tài khoản StudySnap có email trong `ADMIN_EMAILS`; tài khoản khác bị từ chối. Token chỉ lưu trong
`sessionStorage` của tab. Gồm bốn tab:

- **Tổng quan**: cùng dữ liệu với `/status`, không cần `STATUS_PAGE_TOKEN`; thêm thẻ **Chia sẻ môn học trong server** có công tắc tổng `courseSharing` (mặc định bật). Tắt thì mọi môn đã chia sẻ biến mất khỏi thành viên khác (`/v1/shared/*` rỗng hoặc 404), cài đặt chia sẻ của từng môn được giữ nguyên.
- **Gia sư AI** (tab đổi tên từ "Claude Agent" ở Đợt 10): công tắc **Cho thành viên dùng gia sư** (chung cho mọi runtime), một thẻ cho mỗi runtime (Claude Agent, Codex) với trạng thái sẵn sàng, phiên bản, tài khoản của CLI, model, nút Kiểm tra lại, Đăng nhập, Đăng xuất và **Đặt làm mặc định**. Xem §6 và §7.
- **Phiên gia sư**: 50 phiên gần nhất kèm trạng thái, token và chi phí. Bấm một phiên để xem điều kiện học, sơ đồ lộ trình (chỉ đọc, kéo và zoom bằng chuột) và số câu đã hỏi theo node.
- **Dữ liệu**: trình quản lý DB, duyệt từng bảng có phân trang và lọc. Chỉ bảng và cột nằm trong chính sách mới sửa hoặc xoá được; cột mật khẩu, token và khoá API đã mã hoá luôn hiện `•••`. Xoá hiện số bản ghi con sẽ mất theo và phải gõ lại tên bảng.

API phía sau là `/v1/admin/*` (JWT + `ADMIN_EMAILS`); tab Gia sư AI dùng `/v1/admin/runtimes*`, các route
`/v1/admin/claude*` cũ vẫn chạy như alias của Claude Agent. Đăng nhập, đăng xuất CLI, đổi runtime mặc định
(`TUTOR_RUNTIME_DEFAULT_CHANGED`) và đổi công tắc gia sư cho thành viên, công tắc chia sẻ môn học
(`COURSE_SHARING_CHANGED`) đều ghi `audit_logs`. Sửa và xoá bản ghi trong tab Dữ liệu ghi `DB_ROW_UPDATED`
và `DB_ROW_DELETED`.

### Nâng cấp lên Đợt 9: migration và build lại app

Đợt 9 thêm migration `20261113090000_tutor_prefs_roadmap` (cột `preferences` của phiên và `summary`,
`quiz_target`, `quiz_asked` của node). Sau khi `git pull`, build lại image `api` và `deck-worker` như Đợt 8
để migration chạy trước khi dùng bản mới. Local: `docker compose --profile app up -d --build`.

App có thêm `react-native-svg` (native): phải build lại dev build hoặc bản Release, không chỉ tải lại JS,
và đóng gói lại IPA trước khi phát hành.

### Nâng cấp lên Đợt 10: migration, Codex và build lại image

Đợt 10 thêm migration `20261113100000_tutor_runtime` (cột `tutor_runtime` ở `server_settings`, mặc định
`CLAUDE_CLI`; mỗi phiên gia sư giữ runtime lúc bắt đầu). Image `api` cài thêm `@openai/codex` 0.163.0 và
volume `codex_home` (xem §7). Sau khi `git pull`, build lại `api` và `deck-worker` để migration chạy trước:
`docker compose --profile app up -d --build`. Không cần cấu hình gì thêm nếu chỉ dùng Claude Agent như trước.

App Đợt 10 không có native module mới, nhưng có màn tạo môn học mới (`courses/new`) và màn lộ trình toàn màn
hình; đóng gói lại IPA như Đợt 9 trước khi phát hành.

## 5. Client trỏ tới server nào

- Build: `EXPO_PUBLIC_API_BASE_URL=https://<API_DOMAIN>/v1` (production) hoặc
  `http://<IP-LAN>:3000/v1` (local) được nhúng lúc build.
- Lúc chạy: màn hình đăng nhập hiển thị máy chủ đang dùng. Nút **Cài đặt** (có cả
  trước khi đăng nhập) gồm ngôn ngữ, giao diện và Dev mode để đổi URL API mà không
  cần build lại. Khi server chuyển từ local sang domain thật, chỉ cần nhập URL mới ở đó.
- Không kết nối được thì màn đăng nhập báo lỗi kèm URL máy chủ và gợi ý đổi trong Cài đặt.

## 6. Claude Agent (server)

Runtime gia sư AI chạy `claude` CLI (Claude Code) bên trong container API. Quyền dùng có hai tầng:

- **Chủ host** (email trong `ADMIN_EMAILS`) luôn dùng được. Muốn cho thành viên khác dùng, bật
  công tắc **Cho thành viên dùng gia sư** ở tab Gia sư AI của `/admin` (lưu trong DB,
  mặc định đóng, ghi audit `CLAUDE_ACCESS_CHANGED`). Đóng công tắc chỉ chặn buổi học mới; buổi
  đang dở vẫn kết thúc được.
- **Mỗi người dùng** tự bật **Gia sư AI** trong Cài đặt của app (mặc định tắt). Không giới hạn mức dùng.

**Nên dùng `ANTHROPIC_API_KEY` khi mở cho thành viên.** Anthropic không cho dùng đăng nhập
claude.ai/hạn mức gói Claude để phục vụ người khác. Server không chặn việc này: khi công tắc bật mà
nguồn xác thực không phải `api-key`, `/admin` chỉ hiện cảnh báo và chủ host tự chịu trách nhiệm.

1. Bật: đặt `CLAUDE_AGENT_ENABLED=true` (tuỳ chọn `CLAUDE_CLI_MODEL=sonnet|opus|haiku`) rồi
   `docker compose --profile app up -d --build api`. Image cài sẵn Claude Code CLI 2.1.311.
2. Đăng nhập (khuyến nghị dùng trình duyệt): mở `/admin`, vào tab **Gia sư AI**, thẻ Claude Agent, bấm **Đăng nhập Claude Agent**.
   Server chạy `claude auth login` trong container và đưa ra link đăng nhập Claude. Mở link,
   cho phép, sao chép mã mà trang Claude hiện ra, dán vào ô rồi bấm **Xác nhận mã**. Phiên đăng nhập
   hết hạn sau 10 phút. Có thể đăng nhập trước khi bật `CLAUDE_AGENT_ENABLED`.
   Thông tin đăng nhập (credentials và `.claude.json`) nằm trong volume `claude_home`
   (`CLAUDE_CONFIG_DIR=/home/node/.claude`), giữ qua các lần build lại và restart.
   Cách khác:
   - `docker compose exec api claude auth login`.
   - Chạy `claude setup-token` trên máy cá nhân, đặt kết quả vào `CLAUDE_CODE_OAUTH_TOKEN` trong `.env`.
     Khi biến này (hoặc `ANTHROPIC_API_KEY`) có giá trị thì nó được ưu tiên hơn đăng nhập CLI; trang `/admin` sẽ cảnh báo.
3. Kiểm tra: bấm **Kiểm tra lại** trong `/admin`, hoặc
   `curl -H "Authorization: Bearer $TOKEN" "http://<host>:3000/v1/ai/runtimes?refresh=1"`.
   Kết quả phải là `ready`. Các trạng thái khác: `disabled`, `not-installed`,
   `update-required` (dưới `CLAUDE_CLI_MIN_VERSION`), `not-authenticated`, `error` (kèm `message`).
4. Trên app (admin, hoặc thành viên khi host đã mở công tắc và họ đã bật **Gia sư AI** trong Cài đặt), mở một
   môn học, chọn tuần có slide `READY` hoặc ảnh đã gắn slide. Thẻ **Gia sư AI** chỉ hiện khi bước 3 ra `ready`;
   khi host chưa mở, thành viên không thấy gì. Nhập mục tiêu (không
   bắt buộc), bấm **Học với gia sư**. Mỗi tài khoản chỉ có một buổi đang chạy; **Tiếp tục buổi học** mở
   lại buổi đó, còn **Bắt đầu buổi mới** sẽ kết thúc buổi cũ. Việc sinh Card vẫn dùng provider hệ thống.

Trong buổi học, app theo dõi `GET /v1/tutor/sessions/:id/events` (SSE qua `expo/fetch`). Mất mạng thì
app tự nối lại kèm `Last-Event-ID`, nên không mất hay lặp event. Câu hỏi thăm dò và quiz trả lời bằng lựa
chọn hoặc tự gõ, kèm mức tự tin 1–4 (Đoán / Hơi chắc / Khá chắc / Chắc chắn) và phần suy nghĩ
không bắt buộc. Bài giảng hiển thị markdown rút gọn; chip **Slide N**/**Ảnh N** mở slide được trích dẫn.
Buổi tạm dừng (`IDLE`, ví dụ sau khi restart API) có nút **Tiếp tục**. Buổi đã kết thúc chỉ xem lại.

Token và chi phí: mỗi lần gọi API, server cộng token (input gồm cả cache đọc/ghi) từ `message_delta`
của CLI. Chi phí lấy từ `total_cost_usd` của CLI cộng dồn qua các tiến trình con. Phần chưa được CLI tính
giá (khi người học kết thúc giữa lượt) được ước tính theo giá niêm yết trong
`server/src/ai/claude-cli/pricing.ts`; đổi giá thì sửa file này.

Cách CLI được chạy: mỗi buổi học một tiến trình `claude -p` stream-json trong thư mục tạm trống,
tắt mọi tool có sẵn, hook, slash command, CLAUDE.md và việc lưu session; Claude chỉ thấy các tool
gia sư qua một MCP server ở `127.0.0.1` có bearer token riêng. Tiến trình con chỉ nhận `PATH`,
`HOME`, `LANG`, `CLAUDE_CONFIG_DIR`, proxy, `ANTHROPIC_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`; không nhận secret của
server. Tiến trình tự dừng sau `CLAUDE_IDLE_MS` (10 phút) không hoạt động; câu trả lời tiếp theo
mở lại tiến trình và phát lại lịch sử từ database.

## 7. Codex và runtime mặc định (server)

Ngoài Claude Agent, server có runtime **Codex** (`codex` CLI của OpenAI, id `CODEX_CLI`). Mỗi runtime được
đăng nhập riêng trong `/admin`, còn **runtime mặc định** là một lựa chọn cho cả server: buổi học mới dùng
runtime đó, buổi đang dở và buổi cũ giữ runtime lúc bắt đầu. Chưa có runtime nào được chọn thì mặc định là Claude Agent.

Bật Codex (đặt trong `.env` hoặc môi trường của `api`):

- `CODEX_AGENT_ENABLED=true` (mặc định `false`). Tắt thì Codex không sẵn sàng và không chọn làm mặc định được.
- `CODEX_BIN` (mặc định `codex`), `CODEX_CLI_MIN_VERSION` (mặc định `0.163.0`; dưới bản này là `update-required`),
  `CODEX_MODEL` (để trống thì dùng model mặc định của CLI).
- `OPENAI_API_KEY`: nếu có, server truyền cho CLI và coi Codex đã đăng nhập; khi đó không cần luồng đăng nhập trong `/admin`.
- Image `api` cài sẵn `@openai/codex@0.163.0` và mount volume `codex_home` tại `/home/node/.codex`
  (`CODEX_HOME`), nên đăng nhập giữ qua các lần build lại và restart.

Đăng nhập Codex: mở `/admin`, tab **Gia sư AI**, thẻ Codex, bấm **Đăng nhập Codex**. Server chạy
`codex login --device-auth` và hiện một URL cùng mã thiết bị. Mở URL trên bất kỳ thiết bị nào, nhập mã và xác nhận;
không cần dán mã lại vào server. Đăng xuất bằng nút **Đăng xuất Codex** trên cùng thẻ. Trạng thái `not-authenticated`
nghĩa là chưa đăng nhập và chưa có `OPENAI_API_KEY`.

Chọn runtime mặc định: trong cùng tab, bấm **Đặt làm mặc định** ở thẻ runtime muốn dùng. Server kiểm tra lại
trạng thái ngay; runtime chưa `ready` bị từ chối (HTTP 400) và mặc định cũ được giữ. App đọc runtime đang dùng
từ `GET /v1/ai/runtimes` (`tutor.runtime`) và hiện nhãn tương ứng; trong bảng phiên gia sư của `/admin` có cột runtime.

Lưu ý về đăng nhập bằng gói thuê bao cá nhân (áp dụng cho cả Claude Agent và Codex): nhà cung cấp có thể không
cho dùng đăng nhập gói cá nhân để phục vụ người khác. Khi mở gia sư cho thành viên, nên dùng API key của nhà cung
cấp (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`). Server không chặn việc này; `/admin` chỉ cảnh báo khi nguồn xác thực
không phải API key, và chủ host tự chịu trách nhiệm.

Trạng thái kiểm chứng: đăng nhập Codex từ `/admin` và một buổi học chạy trên Codex chưa được kiểm chứng end-to-end
trên môi trường thật; các bước trên là hướng dẫn theo thiết kế, xem [docs/mvp-readiness.md](mvp-readiness.md).
