# Đợt 10 — Lộ trình ngoài khung chat, nhiều runtime gia sư, sửa tab Môn học

## Context

Sau Đợt 9, sơ đồ node đã chạy trên server và trong app, nhưng người học chỉ thấy lộ trình khi đang ở trong khung chat 1-1 với gia sư. Chủ dự án muốn:

1. **Lộ trình hiện ở ba nơi nữa** (đã chọn cả ba): màn lộ trình toàn màn hình, thẻ Gia sư AI trên màn tuần, và phần tổng hợp theo môn học.
2. **Thêm runtime gia sư cấu hình trên server**: OpenAI Codex CLI và Google Antigravity CLI (`agy`) cạnh Claude Code. Host đăng nhập từng cái trong `/admin` và chọn **một runtime mặc định cho cả server** (đã chọn).
3. **Tab Môn học**: form tạo môn dời sang **màn hình riêng** (đã chọn) để danh sách môn hiện ngay; nút quay lại đang hiện chữ "(tabs)" phải sửa.

Làm trên nhánh mới `dot10-tutor-runtimes` tách từ `dot9-tutor-roadmap` (9 commit, chưa push). Mốc test hiện tại: server 297, client 122.

## Hiện trạng đã khảo sát

- **Runtime**: `tutor.service.ts` gắn chặt với Claude qua `TutorProcessFactory` → `ClaudeCliProcess` (`start`, `sendUser`, `abort`, `alive`, `stderrTail`, `onEvent: CliEvent`, `onExit`) và `ClaudeAgentGate.readiness`. Tool gia sư được phục vụ qua MCP HTTP loopback có bearer token (`server/src/ai/claude-cli/mcp-bridge.ts`), không phụ thuộc Claude. Phần pha, tool, sự kiện, `replayText` (dựng lại hội thoại khi respawn) đều trung lập.
- **Cột `TutorSession.runtime`** đã có, mặc định `"CLAUDE_CLI"`, service chưa từng gán. `ServerSetting` là một dòng (`id = 1`).
- **CLI trên máy**: `codex` 0.163.0 có `exec --json`, `exec resume <id>`, `-c key=value`, `mcp add --url --bearer-token-env-var`, `login --device-auth | --with-api-key | status`. `agy` 1.0.13 chỉ có `--print` (văn bản thường, timeout mặc định 5 phút), `--conversation <id>`, `--model`, `plugin import`; **chưa rõ** cách khai báo MCP server và đăng nhập không cần trình duyệt.
- **Client**: form tạo môn nằm thẳng trong `client/app/(tabs)/courses.tsx:91-116`, luôn mở, đẩy danh sách xuống dưới. Root Stack ở `client/app/_layout.tsx:94-109` không đặt nhãn quay lại nên iOS lấy tên route "(tabs)". `PlanGraph` (`client/src/features/tutor/PlanGraph.tsx`) chỉ có state cục bộ, tái dùng được. `listTutorSessions(weekId)` không trả node; `getTutorSession` trả `nodes` (server đã có `summary/quizTarget/quizAsked`, kiểu ở client chưa khai báo).

## Thiết kế

### A. Lớp runtime gia sư (server)

Thư mục mới `server/src/ai/tutor-runtime/`:

```ts
export type TutorRuntimeId = 'CLAUDE_CLI' | 'CODEX_CLI' | 'AGY_CLI';
export interface TutorRuntimeProcess { readonly alive: boolean; readonly stderrTail: string; sendUser(text: string): void; abort(): void }
export interface TutorRuntimeStart { model: string; systemPrompt: string; tools: BridgeTool[]; turnTimeoutMs: number; idleMs: number; onEvent(e: CliEvent): void; onExit(i: ExitInfo): void }
export interface TutorRuntime {
  readonly id: TutorRuntimeId; readonly label: string; readonly toolPrefix: string;   // 'mcp__studysnap__' cho Claude
  enabled(): boolean; models(): string[]; defaultModel(): string;
  readiness(force?: boolean): Promise<Readiness>;
  start(options: TutorRuntimeStart): Promise<TutorRuntimeProcess>;
  login?: RuntimeLogin;   // start() → { loginId, url, userCode? }, submitCode?, cancel, logout, status
}
```

- `CliEvent`, `ExitInfo`, `Readiness`, `BridgeTool`, `startMcpBridge` giữ nguyên dạng, dùng chung cho mọi runtime.
- `TutorRuntimeRegistry`: `get(id)`, `all()`, `active()` (đọc `ServerSetting.tutorRuntime`, rơi về `CLAUDE_CLI`).
- `ClaudeTutorRuntime` bọc code hiện có (`ClaudeCliProcess`, `ClaudeReadinessService`, `ClaudeLoginService`), không đổi hành vi.
- `tutor.service.ts`: thay `TUTOR_PROCESS_FACTORY` + readiness của Claude bằng registry. `create` gán `runtime` = runtime mặc định lúc tạo; `respawn` dùng `session.runtime` (phiên cũ không bị đổi runtime giữa chừng). Chuỗi `NUDGE` và lỗi "chưa sẵn sàng" lấy `toolPrefix`/`label` từ runtime. Mã lỗi mới `TUTOR_RUNTIME_NOT_READY`, giữ `CLAUDE_AGENT_NOT_READY` khi runtime là Claude.
- Prisma: `ServerSetting.tutorRuntime String @default("CLAUDE_CLI") @map("tutor_runtime") @db.VarChar(30)`; một migration. Thêm cột vào `DB_POLICY` là **không** sửa được (đổi qua tab runtime để có kiểm tra sẵn sàng).
- `GET /v1/ai/runtimes` (`server/src/ai-provider/runtimes.controller.ts`): giữ khoá `claudeAgent`, thêm `tutor: { runtime, label, status, optedIn }` cho app.
- Admin API (thay các route `admin/claude/*`, web admin là nơi duy nhất gọi): `GET admin/runtimes` (mọi runtime: readiness, auth, model, enabled, `isDefault`), `PUT admin/runtimes/default`, `POST admin/runtimes/:id/login`, `POST admin/runtimes/:id/login/:loginId/code`, `DELETE admin/runtimes/:id/login/:loginId`, `POST admin/runtimes/:id/logout`. `PUT admin/claude/access` đổi tên thành `PUT admin/runtimes/access` (công tắc mở cho thành viên vẫn là một, áp cho runtime mặc định). Đặt mặc định một runtime chưa `ready` bị từ chối 400.

### B. Runtime Codex (`server/src/ai/codex-cli/`)

- Mỗi lượt là một tiến trình: `codex exec --json --skip-git-repo-check --ephemeral? -C <tmpdir> -m <model> -c mcp_servers.studysnap.url=… -c mcp_servers.studysnap.bearer_token_env_var=STUDYSNAP_MCP_TOKEN -c mcp_servers.studysnap.tool_timeout_sec=<idle>`; `sendUser` lần sau dùng `codex exec resume <thread_id> --json`. Prompt hệ thống ghi vào `AGENTS.md` trong thư mục tạm (Codex không có cờ system-prompt-file). Sandbox chỉ đọc, thư mục tạm rỗng.
- Bộ ánh xạ JSONL → `CliEvent` (`thread.started` → `init`, tin nhắn agent → `assistant_text`, `turn.completed` → `result` + usage). Chi phí: `costUsd = null` khi đăng nhập ChatGPT; không ước tính.
- Sẵn sàng: `codex --version` ≥ bản tối thiểu + `codex login status`. Đăng nhập trong `/admin`: `codex login --device-auth` (hiện URL + mã cho host), hoặc biến `OPENAI_API_KEY`.
- Env: `CODEX_AGENT_ENABLED` (mặc định false), `CODEX_BIN`, `CODEX_CLI_MIN_VERSION`, `CODEX_MODEL`. Docker: `npm install -g @openai/codex@0.163.0`, volume `codex_home:/home/node/.codex`.
- **Bước đầu của task là spike** với `codex` 0.163.0 trên máy: chạy một lượt thật với MCP bridge giả để chốt tên sự kiện JSONL, cú pháp `-c mcp_servers…`, và đầu ra của `--device-auth`; lưu mẫu vào `codex-cli/testing/` làm fixture. Tên cờ ở trên là giả thuyết cho tới khi spike xác nhận.

### C. Runtime Antigravity (`server/src/ai/agy-cli/`) — có cổng khả thi

- Spike có giới hạn (tối đa ~40 lượt tool) trả lời ba câu: (1) `agy -p` có gọi được MCP server HTTP do ta khai báo không, khai báo ở đâu (`~/.gemini/antigravity-cli/…`, plugin); (2) có đầu ra máy đọc được hay chỉ văn bản; (3) đăng nhập và cài đặt trong container Linux không có trình duyệt có làm được không.
- **Nếu cả ba đạt**: viết adapter cùng giao diện (mỗi lượt một tiến trình, `--conversation` để nối lượt, `--print-timeout` = idle).
- **Nếu không**: không viết adapter; ghi kết quả spike vào `docs/` và báo lại. Runtime `AGY_CLI` không xuất hiện trong `/admin`. Không cố vá bằng cách cào văn bản.

### D. Web admin

Tab "Claude Agent" thành "Gia sư AI": mỗi runtime một thẻ (trạng thái, phiên bản, tài khoản, model, nút đăng nhập/đăng xuất theo luồng của runtime đó, nút "Đặt làm mặc định"), giữ công tắc mở cho thành viên và cảnh báo đăng nhập bằng gói thuê bao cá nhân. Bảng "Phiên gia sư" thêm cột runtime. File: `server/src/admin/web/assets/app.js`, `index.html`, `app.css`.

### E. Lộ trình ngoài khung chat (client + một ít server)

- Server (trong task A vì cùng file): `GET /v1/tutor/sessions` nhận thêm `courseId` (thay cho `weekId`), mỗi dòng thêm `runtime`, `weekId`, `weekTitle`, `plan: { total, known, checked }` (`checked` = node `CHECKED`, `known` = `KNOWN`).
- `client/src/api/tutor.ts`: kiểu node thêm `summary`, `quizTarget`, `quizAsked`; `listTutorSessions({ weekId } | { courseId })`; kiểu dòng thêm `plan`.
- `client/src/domain/tutor.ts`: `nodesFromDetail(detail): TutorNode[]` ánh xạ node server → `TutorNode`; item câu hỏi/giảng giữ thêm `nodeKey`.
- `PlanGraph`: thêm prop `fill?: boolean` (chiếm hết chiều cao) và `compact?: boolean` (ẩn nút zoom, tự vừa khung, không chọn node).
- **Màn toàn màn hình** `client/app/tutor/plan/[sessionId].tsx`: sơ đồ `fill`, chạm node hiện tóm tắt, trạng thái, "Đã hỏi a/b câu" và danh sách câu hỏi đã làm ở node đó (lọc item theo `nodeKey`). Mở từ nút mở rộng ở tiêu đề "Lộ trình" trong chat, từ thẻ tuần và từ màn môn.
- **Màn tuần**: `TutorEntry.tsx` hiện sơ đồ `compact` của phiên gần nhất có lộ trình + dòng "x/y bước đã kiểm tra"; chạm mở màn toàn màn hình. Mỗi dòng phiên cũ thêm tiến độ `x/y`.
- **Màn môn học** `client/app/courses/[courseId].tsx`: khối "Lộ trình gia sư" liệt kê phiên của mọi tuần trong môn (tên tuần, mục tiêu, thanh tiến độ `checked/total`), chạm mở màn toàn màn hình. Ẩn khi môn chưa có phiên nào có lộ trình.
- App dùng `tutor.status` từ `/v1/ai/runtimes` thay cho `claudeAgent` để quyết định hiện thẻ gia sư.

### F. Tab Môn học và nút quay lại

- `client/app/courses/new.tsx` (theo mẫu `client/app/captures/new.tsx`): chuyển nguyên form + `submit()` từ `courses.tsx:34-39, 67-82, 91-116`; tạo xong `router.replace('/courses/' + id)`. Đăng ký trong root Stack.
- `client/app/(tabs)/courses.tsx`: còn tiêu đề, nút "Tạo môn học" (`router.push('/courses/new')`), danh sách, phần chia sẻ. Sửa câu trạng thái rỗng (không còn "ở trên"). `MODES`/`courseModeLabel` chuyển sang `client/src/domain/` để hai màn dùng chung.
- `client/app/_layout.tsx:94`: thêm `headerBackTitle: t('Quay lại')` vào `screenOptions` của root Stack, áp cho mọi màn dùng nút quay lại mặc định (môn học, tuần, gia sư, chụp ảnh). Các màn tự vẽ nút quay lại không đổi.

## Chia việc cho sub-agent

Mỗi agent chỉ nhận mục thiết kế của mình + danh sách file; grep trước rồi đọc đúng đoạn; không đọc lockfile, `node_modules`, `client/ios`; báo cáo ≤150 từ (file đổi, số test, điểm lệch, phần chưa kiểm chứng). Agent chạy song song không tự commit; phiên chính commit theo phạm vi (không có trailer Co-Authored-By), không push. Trước khi phát việc, phiên chính ghi các mục A–F thành spec `docs/superpowers/specs/2026-11-13-tutor-runtimes-roadmap-surfaces-design.md` để agent đọc theo mục.

| Đợt | Agent | Việc | Phạm vi file | Model |
|---|---|---|---|---|
| 1 ∥ | C1 | Mục A + phần server của E | `server/src/ai/tutor-runtime/**`, `server/src/ai/claude-cli/**`, `server/src/tutor/**`, `server/src/ai-provider/runtimes.controller.ts`, `server/src/admin/admin-console.*`, `server/prisma/**` | Sonnet |
| 1 ∥ | C2 | Mục F | `client/app/_layout.tsx`, `client/app/(tabs)/courses.tsx`, `client/app/courses/new.tsx`, `client/src/domain/course-mode.ts` | Sonnet |
| 1 ∥ | C3 | Mục E phần client | `client/app/tutor/**`, `client/app/courses/[courseId].tsx`, `client/src/features/tutor/**`, `client/src/api/tutor.ts`, `client/src/domain/tutor*.ts` | Sonnet |
| 2 ∥ | C4 | Mục B (spike → adapter) | `server/src/ai/codex-cli/**`, đăng ký registry, `server/src/config/env.ts`, `server/Dockerfile`, `docker-compose.yml` | Sonnet |
| 2 ∥ | C5 | Mục D | `server/src/admin/web/**` | Sonnet |
| 3 | C6 | Mục C (spike; adapter chỉ khi đạt) | `server/src/ai/agy-cli/**`, đăng ký registry/env/Docker nếu đạt | Sonnet |
| 4 | C7 | OpenAPI, README, `docs/mvp-readiness.md`, `docs/deployment.md`, i18n | `contracts/**`, `docs/**`, `client/src/i18n/**` | Haiku |

C2 và C3 không đụng chung file (C2 chỉ thêm `Stack.Screen` cho `courses/new`; C3 thêm `tutor/plan/[sessionId]` — cả hai sửa `_layout.tsx` khác dòng, nên **C3 không sửa `_layout.tsx`**: phiên chính đăng ký route của C3 khi gộp). C6 chạy sau C4 vì cùng sửa registry, env và Dockerfile. Spike của C4 và C6 gọi `codex`/`agy` thật bằng tài khoản đang đăng nhập trên máy, tốn vài lượt nhỏ.

## Kiểm chứng

1. Sau mỗi đợt: `pnpm test` và `pnpm typecheck` ở gốc; server ≥ 297, client ≥ 122, không test nào hỏng.
2. Test mới bắt buộc: registry (runtime mặc định, rơi về Claude, phiên giữ runtime khi respawn), từ chối đặt mặc định runtime chưa sẵn sàng, ánh xạ sự kiện Codex từ fixture thật, `list` theo `courseId` + `plan`, `nodesFromDetail`, reducer giữ `nodeKey`.
3. Docker: build lại `api` + `deck-worker`, migration `tutor_runtime` áp vào Postgres local (sao lưu trước), `codex --version` chạy trong container.
4. HTTP: `GET /v1/admin/runtimes`, đổi mặc định, `GET /v1/tutor/sessions?courseId=…` với tài khoản seed.
5. Thật: đăng nhập Codex trong `/admin` (cần chủ dự án nhập mã thiết bị), tạo một phiên gia sư chạy Codex qua PROBE → PREFS → PLAN; chạy lại một phiên Claude để chắc không hồi quy.
6. Simulator iPhone 17 (iOS 27.2), bản Release: tab Môn học chỉ còn danh sách + nút tạo; màn tạo môn; nút quay lại ghi "Quay lại"; sơ đồ thu nhỏ trên màn tuần; khối lộ trình trên màn môn; màn lộ trình toàn màn hình. Chụp màn hình từng màn.
7. Đóng gói lại `StudySnap-unsigned.ipa`. Bản ký personal team vẫn ngoài phạm vi (cần biến thể dựng tay, chưa giải quyết từ Đợt 9).

## Rủi ro và giới hạn

- **Antigravity có thể không làm được** trong container không trình duyệt; kế hoạch dừng ở báo cáo spike nếu vậy.
- Tên cờ và sự kiện của Codex ở mục B chưa được chạy thử; spike của C4 là nguồn sự thật, adapter viết theo fixture.
- Mở runtime đăng nhập bằng gói thuê bao cá nhân (ChatGPT, Google) cho thành viên khác có thể trái điều khoản của nhà cung cấp, giống cảnh báo hiện có với Claude; `/admin` hiện cảnh báo, quyết định thuộc về host.
- Ngoài phạm vi: người học tự chọn runtime, lộ trình bền vững qua nhiều phiên, sửa IPA ký personal team.
