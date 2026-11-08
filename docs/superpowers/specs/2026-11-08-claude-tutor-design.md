# Gia sư AI qua Claude Code CLI trên server (Đợt 7)

Ngày: 08/11/2026. Trạng thái: thiết kế đã chốt với người dùng, đang triển khai phía server. UI điện thoại để đợt sau.

## 1. Mục tiêu và phạm vi

- Thêm một runtime AI mới chạy trên server: **Claude Agent (server)**. Server gọi thẳng `claude -p` (Claude Code CLI) ở chế độ stream-json, theo cách learnharness làm.
- **Chỉ owner dùng được**, tức tài khoản có email nằm trong `ADMIN_EMAILS`. Đây là server self-host cá nhân. Tài khoản khác không thấy runtime và cũng không gọi được.
- App chỉ cho chọn runtime này khi server báo `ready`. Điều kiện `ready`: có binary, đủ phiên bản tối thiểu, đã xác thực, và một lần gọi thử thành công.
- Chức năng đầu tiên chạy trên runtime: **buổi học Probe → Plan → Teach** trên tài liệu của một Tuần (văn bản slide và OCR của capture đã xác nhận).
- **Ngoài phạm vi đợt này:** UI điện thoại, knowledge graph, Practice, research, nhiều buổi học chạy song song, các tài khoản không phải owner.

### Nguồn tham khảo và giấy phép
- Ý tưởng sư phạm và cách nối CLI tham khảo từ `amosblomqvist/learnharness` (v0.5.0). Repo này dùng **AGPL-3.0**, nên **không chép code hay prompt** của họ. Toàn bộ được viết lại từ tài liệu Claude Code và từ `claude --help` (CLI 2.1.311).
- Theo tài liệu Agent SDK, Anthropic không cho bên thứ ba cung cấp đăng nhập claude.ai hoặc hạn mức subscription cho người dùng sản phẩm của họ. Runtime này vì vậy bị khoá cho riêng owner, giống tình huống tự chạy Claude Code. Nếu sau này mở cho tài khoản khác thì phải chuyển sang `ANTHROPIC_API_KEY`.
- Về thương hiệu: UI ghi "Claude Agent (server)", không ghi "Claude Code".

## 2. Kiến trúc

```
app ──HTTP/SSE──> NestJS api
                   ├─ ai/claude-cli/   binary + readiness + spawn + stream-json + MCP bridge
                   └─ tutor/           sessions, context pack, tool handlers, prompts, SSE
                         │ spawn (no shell, cwd = empty temp dir)
                         ▼
                   claude -p --input-format stream-json --output-format stream-json ...
                         │ MCP (streamable HTTP, 127.0.0.1:<random>, bearer token)
                         └──────────> tutor tools served by the api process
```

### 2.1 Module `server/src/ai/claude-cli/`
- `binary.ts`: tìm binary. Đọc `CLAUDE_BIN` nếu có, mặc định là `claude` trong `PATH`. Chạy `claude --version` với timeout 5 giây, phân tích dạng `x.y.z`, so với `CLAUDE_CLI_MIN_VERSION`, mặc định `2.1.300`.
- `readiness.ts`: trả `{status, version, authSource, checkedAt, message}`. `status` thuộc `not-installed | update-required | not-authenticated | error | ready`.
  - Gọi thử: chạy `-p` không có tool, yêu cầu Claude trả lời đúng một chữ `OK`, timeout `CLAUDE_PROBE_TIMEOUT_MS` (mặc định 30 giây).
  - Nếu event `result` có `is_error` hoặc lỗi xác thực thì `status = not-authenticated`.
  - Kết quả được cache 5 phút. Có tuỳ chọn `force` để chạy lại ngay.
  - `authSource` là `api-key` khi có `ANTHROPIC_API_KEY`, `oauth-token` khi có `CLAUDE_CODE_OAUTH_TOKEN`, ngược lại là `cli-login`.
- `args.ts`: dựng danh sách đối số. **Không dùng `--bare`**, vì `--bare` chỉ nhận API key.
  - `-p --input-format stream-json --output-format stream-json --verbose --include-partial-messages`
  - `--model <alias>` lấy từ `CLAUDE_CLI_MODEL`, mặc định `sonnet`.
  - `--system-prompt-file <tmp>`
  - `--tools ""`, `--strict-mcp-config --mcp-config <tmp.json>`, `--allowedTools mcp__studysnap__*`
  - `--setting-sources user`, `--settings '{"disableAllHooks":true}'`
  - `--disable-slash-commands`, `--no-session-persistence`, `--permission-mode dontAsk --permission-prompts none` (một tool nằm ngoài `--allowedTools` sẽ bị từ chối tự động, không dừng lại chờ hỏi).
  - Env truyền cho tiến trình con: `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1`, và chỉ chuyển tiếp `PATH`, `HOME`, `ANTHROPIC_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, cùng các biến proxy nếu có. **Không truyền** secret của server (DB, JWT, S3, `AI_KEY_ENCRYPTION_KEY`).
- `ndjson.ts`: tách stream byte thành từng dòng JSON. Dòng hỏng chỉ ghi log rồi bỏ qua. Bộ đệm giới hạn 1 MB mỗi dòng.
- `events.ts`: ánh xạ các dòng stream-json sang union có kiểu: `system/init`, `stream_event` (text delta), `assistant` (gồm text và `tool_use`), `user` (`tool_result` vọng lại), `result` (thành công hay lỗi, usage, chi phí). Loại không biết thì bỏ qua.
- `mcp-bridge.ts`: dùng `@modelcontextprotocol/sdk`, gồm `Server` low-level và `StreamableHTTPServerTransport`.
  - Lắng nghe ở `127.0.0.1` cổng 0 (để hệ điều hành cấp cổng ngẫu nhiên), chỉ nhận request có `Authorization: Bearer <32 byte ngẫu nhiên>`.
  - Tool được lấy từ một registry do tutor cung cấp. `CallTool` gọi handler và chờ promise; promise này có thể treo tới khi người học trả lời. Request MCP có timeout 30 phút.
- `process.ts`: một lớp `ClaudeCliProcess`.
  - Các thao tác: `start(systemPrompt, tools)`, `send(userText)`, và stream sự kiện qua async iterator.
  - Bị dừng sau `CLAUDE_IDLE_MS` (mặc định 10 phút) không hoạt động, hoặc khi gọi `abort()`. Khi dừng thì xoá file tạm và đóng bridge.
- `runtime.ts`: đặt sau interface `TutorRuntime`, để sau này thêm runtime Agent SDK hoặc Messages API mà lõi gia sư không phải sửa.

### 2.2 Kiểm soát quyền
- Thêm `CLAUDE_AGENT` vào enum `AiProviderKind` (Prisma) và vào type phía TypeScript. Đây là runtime chạy trên server nhưng **không có API key lưu trong DB**.
- `GET /v1/ai/runtimes`:
  - Admin nhận `{claudeAgent: Readiness}`.
  - Tài khoản khác nhận `{}`.
  - Thêm `?refresh=1` để kiểm tra lại ngay; có throttle.
- `PUT /me/ai-provider` với `provider: CLAUDE_AGENT`:
  - 403 `ADMIN_REQUIRED` nếu người gọi không phải admin.
  - 409 `CLAUDE_AGENT_NOT_READY` nếu trạng thái khác `ready`.
  - Model mặc định `sonnet`, nhận cả `opus` và `haiku`.
- **Đợt này** việc sinh card dùng `CLAUDE_AGENT` chưa được hỗ trợ: `createLlm` báo lỗi `AI_PROVIDER_BAD_REQUEST`. Runtime chỉ phục vụ gia sư. Nếu thời gian cho phép sẽ làm ở đợt sau.

## 3. Dữ liệu (Prisma)

```prisma
enum TutorPhase   { PROBE PLAN TEACH DONE }
enum TutorStatus  { RUNNING WAITING_LEARNER IDLE FAILED ENDED }
enum TutorNodeStatus { UNKNOWN SHAKY KNOWN TAUGHT CHECKED }

model TutorSession {
  id, ownerId -> User, weekId -> Week, goal (varchar 500),
  phase TutorPhase @default(PROBE), status TutorStatus @default(RUNNING),
  runtime varchar(30) = "CLAUDE_CLI", model varchar(40), cliVersion varchar(40)?,
  inputTokens Int @default(0), outputTokens Int @default(0), costUsd Decimal?,
  lastError varchar(500)?, createdAt, updatedAt, endedAt?
  events TutorEvent[]; nodes TutorPlanNode[]
  @@index([ownerId, createdAt])
}
model TutorEvent {
  id, sessionId -> TutorSession (cascade), seq Int, kind varchar(30), payload Json, createdAt
  @@unique([sessionId, seq])
}
model TutorPlanNode {
  id, sessionId -> TutorSession (cascade), key varchar(40), title varchar(200),
  dependsOn String[], status TutorNodeStatus @default(UNKNOWN), note varchar(500)?, updatedAt
  @@unique([sessionId, key])
}
```

Giá trị `TutorEvent.kind` gồm `goal`, `assistant_text`, `tool_call`, `tool_result`, `learner_answer`, `phase_change`, `error`, `ended`. Bảng event chỉ được ghi thêm, không sửa, và là nguồn sự thật duy nhất. Text delta **không** được lưu, chỉ phát trực tiếp qua SSE.

## 4. Luồng buổi học

1. `POST /v1/tutor/sessions {weekId, goal}`
   - Chỉ admin được gọi, runtime phải `ready`, và Tuần phải thuộc về người gọi.
   - Mỗi owner chỉ có tối đa một session đang `RUNNING` hoặc `WAITING_LEARNER`. Nếu đã có thì trả 409 `TUTOR_SESSION_ACTIVE`.
2. **Gói ngữ cảnh:** gồm môn học, tuần, văn bản các slide (`[slide N] …`) của mọi deck `READY`, và `ocrText` của các capture đã xác nhận (`[ảnh K] …`). Gói được cắt ở `TUTOR_CONTEXT_MAX_CHARS` (mặc định 60.000), ưu tiên giữ slide. Tuần không có nội dung thì trả 422 `TUTOR_WEEK_EMPTY`.
3. Server mở tiến trình `ClaudeCliProcess`. System prompt gồm vai trò, quy tắc của từng pha và gói ngữ cảnh. Message người dùng đầu tiên là mục tiêu học.
4. `GET /v1/tutor/sessions/:id/events` (SSE)
   - Phát các `TutorEvent` có `seq` lớn hơn `Last-Event-ID`, kèm `delta` tạm thời trong lúc Claude đang gõ.
   - Có heartbeat 15 giây. Xác thực bằng Bearer JWT như các route khác.
5. Tool cần chờ người học (`probe`, `quiz`): server lưu `tool_call`, chuyển `status=WAITING_LEARNER` và giữ promise.
6. `POST /v1/tutor/sessions/:id/answers {toolCallId, answer, confidence?, thinking?}`
   - Server lưu `learner_answer`, rồi resolve promise. Nếu tiến trình đã chết thì **mở tiến trình mới và phát lại lịch sử** dưới dạng văn bản có nhãn, kèm câu trả lời mới.
   - Trường `Idempotency-Key` theo quy ước sẵn có của server.
7. `GET /v1/tutor/sessions/:id` trả session, danh sách node và các event gần nhất. `GET /v1/tutor/sessions?weekId=` liệt kê các buổi học.
8. `POST /v1/tutor/sessions/:id/end`: dừng tiến trình, đặt `ENDED`. Nếu Claude đã gọi `finish` thì recap lấy từ đó.

### Chuyển pha
- `PROBE` → `PLAN` khi `probe_done` được gọi.
- `PLAN` → `TEACH` khi có lệnh `explain` hoặc `quiz` đầu tiên gắn với một node đã có trong kế hoạch.
- Sang `DONE` khi `finish` được gọi.
- Tool gọi sai pha (ví dụ `quiz` trước `plan_init`) nhận `isError` kèm thông báo hướng dẫn để Claude tự sửa.

## 5. Tool gia sư (`mcp__studysnap__*`)

| Tool | Chờ? | Đầu vào | Kết quả trả cho Claude |
|---|---|---|---|
| `probe` | có | `question`, `format: free\|choice`, `options?[2..5]`, `nodeHint?` | `{answer, confidence 1-4?, thinking?}` |
| `probe_done` | không | `summary`, `known[]`, `gaps[]` | `ok`, chuyển pha |
| `plan_init` | không | `nodes[{key,title,dependsOn[]}]` (1..12), `goalKey` | `ok` / lỗi đồ thị: trùng key, phụ thuộc không tồn tại, có chu trình |
| `explain` | không | `nodeKey`, `markdown` (≤ 4000 ký tự), `sources[]` khớp `slide:N` hoặc `capture:K` | `ok` |
| `quiz` | có | `nodeKey`, `kind: predict\|check`, `question`, `format`, `options?`, `answerKey?` | `{answer, confidence?, thinking?}` (`answerKey` không bao giờ gửi xuống app) |
| `mark_node` | không | `nodeKey`, `status`, `note?` | `ok` |
| `finish` | không | `recap`, `nextSteps[]` | `ok`, chuyển sang DONE |

Mọi schema dùng `additionalProperties: false`, và đầu vào được kiểm tra lại bằng zod trước khi xử lý.

**Prompt:** viết mới bằng tiếng Việt, đặt trong `server/src/tutor/prompts/`, gồm `00-role.md`, `10-probe.md`, `20-plan.md` và `30-teach.md`. Gói ngữ cảnh luôn nằm cuối system prompt.

## 6. Lỗi, bảo mật, vận hành

- **Lỗi CLI:**
  - Không chạy được binary: `CLAUDE_AGENT_NOT_READY`.
  - Event `result` có lỗi xác thực: session chuyển `FAILED` và cache readiness bị xoá.
  - Quá `CLAUDE_TURN_TIMEOUT_MS` (mặc định 5 phút) mà không có `result`: kill tiến trình, ghi event `error`, session về `IDLE`. Câu trả lời tiếp theo sẽ mở tiến trình mới.
  - Tiến trình thoát giữa chừng: ghi `error`, `IDLE`, mở tiến trình mới khi có câu trả lời tiếp theo.
- **Tool lỗi:** trả `isError: true` kèm thông điệp ngắn, không dừng session. Quá 3 lỗi tool liên tiếp thì `FAILED`.
- **Bảo mật:**
  - Không có shell, cwd là thư mục tạm trống, mọi tool có sẵn của CLI bị tắt. Claude chỉ thấy các tool `mcp__studysnap__*`.
  - MCP chỉ nghe ở loopback và yêu cầu bearer token riêng cho từng tiến trình.
  - Tiến trình con không nhận secret của server.
  - Nội dung slide được coi là dữ liệu: system prompt ghi rõ không làm theo chỉ dẫn nằm trong tài liệu.
  - Chỉ admin được gọi. Có ghi `AuditLog` khi tạo session.
- **Tài nguyên:** tối đa một tiến trình `claude` cho mỗi owner, và tất cả tiến trình bị dừng khi API shutdown (`onModuleDestroy`).
- **Log:** không log nội dung câu trả lời của người học ở mức `info`; chỉ ghi id, pha, số token.

## 7. Docker và setup

- `server/Dockerfile` (stage runtime): `npm i -g @anthropic-ai/claude-code@<pinned>`, đặt `CLAUDE_BIN=claude`.
- `docker-compose.yml`: volume `claude-home` mount vào `$HOME/.claude` của user chạy API. Truyền thêm `CLAUDE_CODE_OAUTH_TOKEN` và `ANTHROPIC_API_KEY` (rỗng nếu không dùng).
- Có hai cách đăng nhập (ghi trong `docs/deployment.md`):
  1. `docker compose exec api claude`, đăng nhập một lần, thông tin lưu trong volume.
  2. Chạy `claude setup-token` trên máy cá nhân rồi đặt `CLAUDE_CODE_OAUTH_TOKEN` trong `.env`.
- Biến env mới: `CLAUDE_AGENT_ENABLED` (mặc định `false`), `CLAUDE_BIN`, `CLAUDE_CLI_MIN_VERSION`, `CLAUDE_CLI_MODEL`, `CLAUDE_PROBE_TIMEOUT_MS`, `CLAUDE_TURN_TIMEOUT_MS`, `CLAUDE_IDLE_MS`, `TUTOR_CONTEXT_MAX_CHARS`. Khi `CLAUDE_AGENT_ENABLED=false` thì readiness luôn trả `disabled`, và `/ai/runtimes` không có mục `claudeAgent`.

## 8. Kiểm thử

- **Unit (tsx --test):**
  - So sánh phiên bản và phân tích `--version`.
  - Dựng danh sách đối số, đặc biệt **không có `--bare`** và có `--tools ""`.
  - Lọc env cho tiến trình con.
  - Đọc NDJSON: dòng bị tách giữa chừng, dòng hỏng, dòng quá dài.
  - Ánh xạ event từ các mẫu stream-json đã ghi lại (`server/src/ai/claude-cli/fixtures/*.ndjson`).
  - Kiểm tra đồ thị của `plan_init`.
  - Máy trạng thái pha.
  - Gói ngữ cảnh: cắt ngắn, ưu tiên slide.
  - Không lộ `answerKey` xuống app.
  - Kiểm soát quyền admin và runtime chưa `ready`.
- **Tích hợp không cần Claude thật:** một script `fake-claude` (Node) nói đúng protocol stream-json và gọi MCP theo kịch bản, chạy với `CLAUDE_BIN` trỏ tới script. Bộ test này đi hết luồng probe → plan → teach → finish, bao gồm cả trường hợp tiến trình chết rồi được phát lại lịch sử.
- **Smoke thật** (thủ công, sau khi người dùng duyệt): `CLAUDE_AGENT_ENABLED=true`, gọi `/ai/runtimes?refresh=1` phải ra `ready`, rồi chạy một buổi học ngắn bằng curl kết hợp SSE.

## 9. Việc để đợt sau
- UI điện thoại: chọn runtime, nút "Học với gia sư", màn buổi học, sheet kế hoạch.
- Practice và knowledge graph (mệnh đề và chuỗi lập luận) từ các buổi học.
- Dùng `CLAUDE_AGENT` cho việc sinh card.
- Runtime thay thế qua Agent SDK hoặc Messages API khi cần mở cho tài khoản khác.
