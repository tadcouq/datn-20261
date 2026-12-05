# StudySnap — triển khai production

Cập nhật 05/12/2026 (đến Đợt 21). Tài liệu này chỉ nói về production (domain thật, Caddy HTTPS). Chạy local và thử trên
iPhone cùng Wi-Fi (`scripts/setup-server.sh local`) xem [development.md](development.md). API và deck-worker
dùng chung một image `server/Dockerfile`, đã cài sẵn LibreOffice Impress, Poppler và font DejaVu/Liberation;
bước build dừng với lỗi nếu thiếu tool.

## 1. Tổng quan

| | Production |
|---|---|
| Lệnh | `scripts/setup-server.sh production` |
| Compose | `deploy/docker-compose.production.yml` (postgres, redis, minio, server, deck-worker, caddy) |
| URL API cho app | `https://<API_DOMAIN>/v1` |
| Ảnh/thumbnail | Qua API: `https://<API_DOMAIN>/v1/media?…` (từ 29/11/2026; `MEDIA_DOMAIN` không còn được dùng cho ảnh) |
| TLS | Caddy tự lấy chứng chỉ Let's Encrypt |
| Secret | Script sinh bằng `openssl rand`, ghi `deploy/.env.production` (mode 600, git-ignored) |
| Tài khoản | Không seed; người dùng tự đăng ký trong app |
| Trang trạng thái | `https://<API_DOMAIN>/status?token=<STATUS_PAGE_TOKEN>` |
| Trang quản trị | `https://<API_DOMAIN>/admin` (email trong `ADMIN_EMAILS`) |

Ảnh slide và thumbnail đi qua API (`GET /v1/media`, liên kết ký HMAC ngắn hạn) trên đúng địa chỉ app đang gọi, nên
iPhone chỉ cần tới được API. `deploy/docker-compose.production.yml` vẫn đòi `MEDIA_DOMAIN` và Caddy vẫn có block cho
MinIO; giữ nguyên được, hoặc bỏ ở lần sửa deploy sau.

### Máy self-host trong tailnet (Tailscale)

Không có domain công khai thì dùng HTTPS của Tailscale: trên máy chạy API, `scripts/tailscale-https.sh` chạy
`tailscale serve --bg http://localhost:3000` và in `https://<máy>.<tailnet>.ts.net/v1` (chứng chỉ do Tailscale cấp,
chỉ máy trong tailnet truy cập được; không phải Funnel). Cần bật MagicDNS và HTTPS Certificates trong trang quản trị
Tailscale. Tắt bằng `scripts/tailscale-https.sh off`. API tin `X-Forwarded-*` từ proxy cục bộ (loopback, mạng
riêng), nên liên kết ảnh mang đúng tên `.ts.net`; app cũng tự gắn lại gốc liên kết theo địa chỉ máy chủ của nó.

## 2. Cài đặt trên Linux

Yêu cầu: máy Linux có cổng 80/443 mở, DNS `A`/`AAAA` của `API_DOMAIN` trỏ về máy. `MEDIA_DOMAIN` vẫn phải điền vì compose còn đòi biến này, nhưng ảnh không dùng nó nữa; trỏ DNS cho nó là tuỳ chọn.

```bash
git clone <repo> studysnap && cd studysnap
scripts/setup-server.sh production
```

Script sẽ:

1. Cài Docker Engine và compose plugin nếu chưa có (hỏi trước khi chạy `get.docker.com`).
2. Hỏi domain và email admin, sinh mật khẩu Postgres/MinIO, JWT secret, `STATUS_PAGE_TOKEN`.
3. `docker compose up -d --build` (build image có LibreOffice và Poppler, chạy `prisma migrate deploy`).
4. Chờ `/v1/health/ready` trong container, thử HTTPS công khai, rồi in URL API và trang trạng thái.

Chạy lại script thì `.env.production` cũ được giữ nguyên.

### Biến môi trường

Mẫu đầy đủ ở `deploy/.env.production.example`: `API_DOMAIN`, `MEDIA_DOMAIN`, `ADMIN_EMAILS` (allowlist System Admin),
`CORS_ORIGINS`, `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `MINIO_ROOT_USER`,
`MINIO_ROOT_PASSWORD`, `STATUS_PAGE_TOKEN` (≥16 ký tự), `AI_KEY_ENCRYPTION_KEY`, `AI_SYSTEM_*` (provider hệ thống
sinh Card). Biến của gia sư xem §6 và §7.

### Cài thủ công (sau khi DNS đã trỏ về máy)

```bash
cp deploy/.env.production.example deploy/.env.production
# Điền secret thật và allowlist ADMIN_EMAILS, sau đó:
docker compose --env-file deploy/.env.production \
  -f deploy/docker-compose.production.yml up -d --build
curl -fsS "https://$(sed -n 's/^API_DOMAIN=//p' deploy/.env.production)/v1/health/ready"
```

## 3. Nâng cấp sau khi `git pull`

Luôn build lại image `server` và `deck-worker` để `prisma migrate deploy` chạy trước khi dùng bản app mới;
container còn chạy image cũ thì API thiếu cột/bảng và app báo lỗi thao tác database. Chạy lại lệnh compose ở
trên (có `--build`) hoặc `scripts/setup-server.sh production`.

Migration gần đây: `20261112090000_tutor_access`, `20261112100000_remove_groups_shares`,
`20261112110000_course_mode`, `20261112120000_course_sharing`, `20261113090000_tutor_prefs_roadmap`,
`20261113100000_tutor_runtime` (cột `server_settings.tutor_runtime`, mặc định `CLAUDE_CLI`),
`20261119090000_tutor_assessment`, `20261119100000_course_chapters`, `20261123090000_deck_kind_slide_text_source`
(enum `DeckKind`, cột `decks.kind`, `slides.text_source`; chỉ thêm cột có mặc định), `20261129090000_course_exam_date`
(cột `courses.exam_date`, có thể rỗng). Sao lưu DB trước khi chạy (mục 4).

Từ Đợt 15, nâng cấp server **trước** khi phát app mới: app Đợt 15 gửi bước ôn lớn hơn 3, server cũ trả 422 và
app bỏ lô ôn đó khỏi hàng đợi trên máy.

Từ Đợt 12 image có Tesseract (`tesseract-ocr`, `-eng`, `-vie`) để OCR trang PDF scan lúc ingest; build fail nếu thiếu.
Chạy server ngoài Docker mà không cài Tesseract thì trang scan giữ text rỗng (log `deck.ocrFailed`), mọi thứ khác
vẫn chạy. `TESSERACT_BIN` đổi đường dẫn binary. Deck tải lên trước Đợt 12 không tự OCR lại: tải lại file đó.

OCR dự phòng bằng Claude CLI cho trang scan Tesseract không đọc được (dưới 15 ký tự hoặc độ tin cậy dưới 50): `DECK_OCR_FALLBACK=CLAUDE_CLI` (compose local bật
sẵn; production mặc định `NONE`). `deck-worker` dùng chung volume `claude_home` (đăng nhập ở `/admin`) và chỉ chạy khi
máy chủ đã mở Claude Agent cho chủ deck (từ Đợt 18 không cần chủ deck tự bật gia sư). Mỗi trang mất vài giây và tính vào gói Claude của host; dùng gói
cá nhân cho tài liệu của thành viên có thể trái điều khoản (xem mục 6), nên trên production dùng `ANTHROPIC_API_KEY`.

App có `react-native-svg` (native): build lại dev build hoặc bản Release, không chỉ tải lại JS, và đóng gói lại
IPA trước khi phát hành (xem [development.md](development.md) mục Build iOS).

**Dọn ảnh chia sẻ cũ (một lần, sau khi gỡ nhóm/chia sẻ ảnh).** Ảnh chia sẻ cũ vẫn nằm trong MinIO dưới prefix
`groups/` và không còn bảng nào trỏ tới:

```bash
docker compose --env-file deploy/.env.production -f deploy/docker-compose.production.yml \
  exec -w /app/server server node dist/scripts/cleanup-group-shares.js
```

Ngoài Docker (đọc `server/.env`): `pnpm --filter @studysnap/server run cleanup:group-shares`. Lệnh in số object
đã xoá, chỉ đọc cấu hình storage (không đọc database), chạy trước hay sau migration đều được và chạy lại an toàn
(`Removed 0`). Tài liệu và ảnh của tài khoản nằm dưới `users/<id>/`, không bị đụng tới.

## 4. Backup và restore

Sao lưu Postgres (`pg_dump -Fc`) và MinIO (tar) vào thư mục tuyệt đối, kèm checksum:

```bash
sh deploy/backup.sh /absolute/backup/directory
CONFIRM_RESTORE=studysnap-production sh deploy/restore.sh /absolute/postgres.dump /absolute/minio.tar.gz
```

Restore xoá database và `/data/studysnap-media` hiện có rồi nạp lại; sau đó restart server và kiểm tra
`/v1/health/ready`. Sao lưu cả `deploy/.env.production` cùng bản backup: mất file này thì không đọc lại được dữ
liệu MinIO/Postgres.

## 5. Vận hành: `/status`, `/admin`, phiên bản app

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

Trang không đọc Docker socket. Trạng thái "container" được suy ra từ kết nối dịch vụ
và heartbeat, nên không cấp quyền root trên host cho API.

### Phiên bản app

Cài đặt của app hiện dòng **Phiên bản** dạng `năm.tháng.ngày.mã_commit` (ví dụ `2026.11.12.c0ae6ba`),
lấy từ commit đang build qua `client/app.config.js`. Build ngoài repo thì đặt biến
`STUDYSNAP_BUILD_VERSION`; không có thì hiện `dev`.

### Trang quản trị `/admin`

Trang này do container `server` phục vụ sẵn, không cần bật thêm gì; `scripts/setup-server.sh production` in địa chỉ `/admin` khi chạy xong.

Trang web tĩnh (không framework, không bước build), nằm ngoài prefix `/v1`. Đăng nhập bằng
tài khoản StudySnap có email trong `ADMIN_EMAILS`; tài khoản khác bị từ chối. Token chỉ lưu trong
`sessionStorage` của tab. Gồm sáu tab (từ Đợt 21; giao diện có điều hướng bàn phím và dùng được trên điện thoại):

- **Tổng quan**: cùng dữ liệu với `/status`, không cần `STATUS_PAGE_TOKEN`; khối **Quyền thành viên** gồm công tắc tổng chia sẻ môn học `courseSharing` (mặc định bật; tắt thì mọi môn đã chia sẻ biến mất khỏi thành viên khác, cài đặt từng môn giữ nguyên) và công tắc **gia sư cho thành viên** (chung cho mọi runtime), kèm cảnh báo khi runtime mặc định dùng gói thuê bao cá nhân; khối **Chi phí gia sư** (số buổi, token, chi phí 24 giờ/7/30 ngày, theo runtime; `GET /v1/admin/usage`).
- **Người dùng**: mỗi người dùng kèm số môn, thẻ đã duyệt, lượt ôn 7/30 ngày, buổi gia sư và chi phí 30 ngày, hoạt động gần nhất; tìm theo email/tên, phân trang (`GET /v1/admin/users`). Lượt ôn chỉ có khi app đã đồng bộ lên máy chủ.
- **Gia sư AI** (trước là "Claude Agent"): một thẻ cho mỗi runtime (Claude Agent, Codex) với trạng thái sẵn sàng, phiên bản, tài khoản của CLI, model, nút Kiểm tra lại, Đăng nhập, Đăng xuất và **Đặt làm mặc định**. Xem §6 và §7.
- **Phiên gia sư**: phân trang, lọc theo trạng thái (`GET /v1/admin/tutor/sessions?page&size&status`, trả `{rows, total, page, size}`). Bấm một phiên (hoặc chọn rồi nhấn Enter; địa chỉ `#tutor/<id>` giữ được khi tải lại) để xem điều kiện học, sơ đồ lộ trình (chỉ đọc, kéo và zoom bằng chuột) và số câu đã hỏi theo node.
- **Nhật ký**: `audit_logs` mới nhất trước, lọc theo hành động (`GET /v1/admin/audit`).
- **Dữ liệu**: trình quản lý DB, duyệt từng bảng có phân trang và lọc. Chỉ bảng và cột nằm trong chính sách mới sửa hoặc xoá được; cột mật khẩu, token và khoá API đã mã hoá luôn hiện `•••`. Xoá hiện số bản ghi con sẽ mất theo và phải gõ lại tên bảng.

API phía sau là `/v1/admin/*` (JWT + `ADMIN_EMAILS`); tab Gia sư AI dùng `/v1/admin/runtimes*`, các route
`/v1/admin/claude*` cũ vẫn chạy như alias của Claude Agent. Đăng nhập, đăng xuất CLI, đổi runtime mặc định
(`TUTOR_RUNTIME_DEFAULT_CHANGED`) và đổi công tắc gia sư cho thành viên, công tắc chia sẻ môn học
(`COURSE_SHARING_CHANGED`) đều ghi `audit_logs`. Sửa và xoá bản ghi trong tab Dữ liệu ghi `DB_ROW_UPDATED`
và `DB_ROW_DELETED`.

### Client trỏ tới server nào

Build nhúng `EXPO_PUBLIC_API_BASE_URL=https://<API_DOMAIN>/v1`. Lúc chạy, **Cài đặt** (có cả trước khi đăng nhập)
có mục **Máy chủ** để đổi URL API mà không cần build lại (lần mở đầu thì bước 2 của thiết lập) (xem [development.md](development.md)). Không kết nối được thì
màn đăng nhập báo lỗi kèm URL máy chủ và gợi ý đổi trong Cài đặt.

## 6. Claude Agent (server)

Runtime gia sư AI chạy `claude` CLI (Claude Code) bên trong container API. Quyền dùng có hai tầng:

- **Chủ host** (email trong `ADMIN_EMAILS`) luôn dùng được. Muốn cho thành viên khác dùng, bật
  công tắc **gia sư cho thành viên** ở Tổng quan → Quyền thành viên của `/admin` (lưu trong DB,
  mặc định đóng, ghi audit `CLAUDE_ACCESS_CHANGED`). Đóng công tắc chỉ chặn buổi học mới; buổi
  đang dở vẫn kết thúc được.
- **Mỗi người dùng** tự bật **Gia sư AI** trong Cài đặt của app (mặc định tắt). Không giới hạn mức dùng.

**Nên dùng `ANTHROPIC_API_KEY` khi mở cho thành viên.** Anthropic không cho dùng đăng nhập
claude.ai/hạn mức gói Claude để phục vụ người khác. Server không chặn việc này: khi công tắc bật mà
nguồn xác thực không phải `api-key`, `/admin` chỉ hiện cảnh báo và chủ host tự chịu trách nhiệm.

1. Bật: đặt `CLAUDE_AGENT_ENABLED=true` (tuỳ chọn `CLAUDE_CLI_MODEL=sonnet|opus|haiku`) rồi
   `docker compose --env-file deploy/.env.production -f deploy/docker-compose.production.yml up -d --build server`. Image cài sẵn Claude Code CLI 2.1.311.
2. Đăng nhập (khuyến nghị dùng trình duyệt): mở `/admin`, vào tab **Gia sư AI**, thẻ Claude Agent, bấm **Đăng nhập Claude Agent**.
   Server chạy `claude auth login` trong container và đưa ra link đăng nhập Claude. Mở link,
   cho phép, sao chép mã mà trang Claude hiện ra, dán vào ô rồi bấm **Xác nhận mã**. Phiên đăng nhập
   hết hạn sau 10 phút. Có thể đăng nhập trước khi bật `CLAUDE_AGENT_ENABLED`.
   Thông tin đăng nhập (credentials và `.claude.json`) nằm trong volume `claude_home`
   (`CLAUDE_CONFIG_DIR=/home/node/.claude`), giữ qua các lần build lại và restart.
   Cách khác:
   - `docker compose --env-file deploy/.env.production -f deploy/docker-compose.production.yml exec server claude auth login`.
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

Bật Codex (đặt trong `.env` hoặc môi trường của `server`):

- `CODEX_AGENT_ENABLED=true` (mặc định `false`). Tắt thì Codex không sẵn sàng và không chọn làm mặc định được.
- `CODEX_BIN` (mặc định `codex`), `CODEX_CLI_MIN_VERSION` (mặc định `0.163.0`; dưới bản này là `update-required`),
  `CODEX_MODEL` (để trống thì dùng model mặc định của CLI).
- `OPENAI_API_KEY`: nếu có, server truyền cho CLI và coi Codex đã đăng nhập; khi đó không cần luồng đăng nhập trong `/admin`.
- Image `server` cài sẵn `@openai/codex@0.163.0` và mount volume `codex_home` tại `/home/node/.codex`
  (`CODEX_HOME`), nên đăng nhập giữ qua các lần build lại và restart.

Đăng nhập Codex: mở `/admin`, tab **Gia sư AI**, thẻ Codex, bấm **Đăng nhập Codex**. Server chạy
`codex login --device-auth` và hiện một URL cùng mã thiết bị. Mở URL trên bất kỳ thiết bị nào, nhập mã và xác nhận;
không cần dán mã lại vào server. Đăng xuất bằng nút **Đăng xuất Codex** trên cùng thẻ. Trạng thái `not-authenticated`
nghĩa là chưa đăng nhập và chưa có `OPENAI_API_KEY`.

Chọn runtime mặc định: trong cùng tab, bấm **Đặt làm mặc định** ở thẻ runtime muốn dùng. Server kiểm tra lại
trạng thái ngay; runtime chưa `ready` bị từ chối (HTTP 400) và mặc định cũ được giữ. App đọc runtime đang dùng
từ `GET /v1/ai/runtimes` (`tutor.runtime`) và hiện nhãn tương ứng; trong bảng phiên gia sư của `/admin` có cột runtime.

Khi mở gia sư cho thành viên, nên dùng `OPENAI_API_KEY` thay cho đăng nhập gói cá nhân; cảnh báo và trách nhiệm như ở §6.

Codex trong production: `deploy/docker-compose.production.yml` hiện chỉ truyền biến và volume của Claude
(`CLAUDE_*`, `ANTHROPIC_API_KEY`, `claude_home`); các biến `CODEX_*`, `OPENAI_API_KEY` và volume `codex_home`
mới có trong `docker-compose.yml` (local). Muốn dùng Codex ở production phải thêm chúng vào file compose
production.

Trạng thái kiểm chứng: đăng nhập Codex từ `/admin` và một buổi học trên Codex chưa được chạy thật; các
bước trên theo thiết kế. Xem [status.md](status.md).
