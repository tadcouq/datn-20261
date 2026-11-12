# Gia sư Claude: chủ host bật cho thành viên, thành viên tự chọn dùng

## Context
Ai dùng StudySnap cũng đăng nhập vào một server do chủ host dựng. Vì vậy Claude Agent là thứ chủ host thiết lập (cài CLI, đăng nhập hoặc đặt API key, bật `CLAUDE_AGENT_ENABLED`). Hiện gia sư bị khoá cứng **chỉ admin** (`ADMIN_EMAILS`), qua `ClaudeAgentGate.isAdmin` ở 3 chỗ:
- `server/src/ai-provider/runtimes.controller.ts:17`
- `server/src/ai-provider/ai-provider.service.ts:103` (`saveServerRun`, provider `CLAUDE_AGENT` để tạo thẻ)
- `server/src/tutor/tutor.service.ts:514` (`assertAdmin`, dùng trong `create` và `owned`)

Mục tiêu:
1. Chủ host có công tắc trong `/admin`: "Cho thành viên dùng gia sư Claude".
2. Mỗi người dùng tự bật/tắt gia sư trong app. Mặc định tắt.
3. Không giới hạn mức dùng.
4. Về điều khoản: chỉ **cảnh báo** (người dùng đã chọn). Khi bật cho thành viên mà server đang dùng đăng nhập gói Claude (`authSource !== 'api-key'`), `/admin` hiện cảnh báo rằng Anthropic không cho dùng hạn mức gói Claude để phục vụ người khác và khuyên dùng `ANTHROPIC_API_KEY`. Code không chặn.

## Server
1. **Prisma migration** `2026111009xxxx_tutor_access`:
   - `model ServerSetting { id Int @id @default(1); tutorForMembers Boolean @default(false) @map("tutor_for_members"); updatedAt DateTime @updatedAt … @@map("server_settings") }`. Chỉ có một dòng, đọc bằng upsert id=1.
   - `User.tutorOptIn Boolean @default(false) @map("tutor_opt_in")`.
2. **Gate** (`server/src/ai/claude-cli/claude-agent.module.ts`): giữ `isAdmin` và `readiness`, thêm `access(user: {id,email}): Promise<{ offered: boolean; optedIn: boolean }>`:
   - `offered` = admin, hoặc `tutorForMembers` đang bật.
   - `optedIn` lấy từ `User.tutorOptIn`.
   - Gate cần PrismaService, nên module import PrismaModule. Cache `tutorForMembers` vài giây là được, hoặc đọc thẳng (bảng một dòng).
3. **`GET /v1/ai/runtimes`**: nếu `offered` thì trả `{ claudeAgent: { ...readiness, optedIn } }`, không thì `{}`. Thêm trường `optedIn` vào contract.
4. **Tuỳ chọn của người dùng**: controller mới `me/tutor` (cùng kiểu `me/ai-provider`):
   - `GET` trả `{ offered, optedIn }`.
   - `PUT {enabled:boolean}`: người chưa được mở (`offered` = false) mà bật thì trả 403 `TUTOR_NOT_OFFERED`; tắt thì luôn cho.
5. **Thay `assertAdmin`** trong `TutorService` bằng `assertAccess(actor)`:
   - chưa được mở thì 403 `TUTOR_NOT_OFFERED`;
   - được mở mà chưa bật thì 403 `TUTOR_NOT_ENABLED`.
   Áp cho `create`. Riêng `owned` (xem/trả lời/kết thúc buổi cũ) chỉ cần là chủ buổi học. Như vậy host tắt công tắc thì người học vẫn kết thúc được buổi đang dở, chỉ không tạo buổi mới.
6. **`saveServerRun`** (provider CLAUDE_AGENT để tạo thẻ): đổi điều kiện admin thành `offered`. Quyền chọn provider để tạo thẻ không liên quan tới opt-in gia sư.
7. **/admin**:
   - `AdminConsoleService.claude()` trả thêm `tutorForMembers`.
   - Thêm `PUT /admin/claude/access {tutorForMembers}`, ghi audit `CLAUDE_ACCESS_CHANGED`.
   - `server/src/admin/web/assets/app.js`, tab Claude Agent: thêm công tắc, đếm số thành viên đã bật (`count tutorOptIn`). Khi bật mà `authSource !== 'api-key'` thì hiện cảnh báo điều khoản (sửa câu ở dòng 217).
8. **OpenAPI** (`contracts/`): thêm `optedIn`, `/me/tutor`, `/admin/claude/access` và các mã lỗi mới.

## App (client)
- `client/src/api/tutor.ts`: thêm kiểu `optedIn`, hàm `getTutorPreference` và `setTutorPreference`.
- `client/app/settings.tsx`: thêm dòng "Gia sư AI" có Switch, cạnh dòng "AI tạo thẻ" (dòng 184). Chỉ hiện khi `/ai/runtimes` có `claudeAgent`. Phụ đề ghi "Do server cung cấp" kèm trạng thái readiness.
- `client/src/features/tutor/TutorEntry.tsx`:
  - không được mở thì không hiện gì;
  - được mở nhưng chưa bật thì hiện thẻ nhỏ "Bật gia sư AI trong Cài đặt" có nút bật nhanh, hoặc không hiện. Mặc định chọn nút bật nhanh;
  - đã bật thì giữ như hiện tại.
  - Sửa comment "Only the server admin…".
- `client/src/i18n/en.json`: thêm chuỗi mới.

## Docs
`docs/mvp-readiness.md` §Đợt 7 và `docs/deployment.md` §6: mô tả quyền 2 tầng (host mở, thành viên tự bật) và cảnh báo nên dùng API key khi mở cho người khác.

## Kiểm chứng
- Test server, sửa hoặc thêm vào `tutor.service.test.ts`, `admin-console.test.ts`, `ai-provider` và `runtimes`:
  - thành viên khi host tắt → `{}` / 403 `TUTOR_NOT_OFFERED`;
  - host bật, chưa opt-in → 403 `TUTOR_NOT_ENABLED`;
  - opt-in → tạo buổi được;
  - host tắt giữa chừng → vẫn `end` được buổi cũ;
  - admin luôn được mở.
- `pnpm -r test`, typecheck, redocly lint.
- Docker local: rebuild `api`, chạy migration, tạo một tài khoản thường. Trên `/admin`: bật công tắc, xem cảnh báo cli-login. Trên app (simulator, theo memory): bật Gia sư AI trong Cài đặt → thẻ hiện ở màn tuần → tạo buổi.
- Commit trên branch `v2-ai-test`, không co-author, không push (người dùng tự push).

## Việc tiếp theo sau thay đổi này (backlog hiện có)
1. **UAT Đợt 7 trên iPhone thật**: chạy trọn một buổi tới `finish`, thử cả khi mất mạng giữa chừng và khi app vào nền; đánh giá chất lượng giảng và trích dẫn slide.
2. **Lỗi nhỏ còn hoãn của Đợt 7**: M1, M2, M3 (rò rỉ tiến trình/bridge/map), M7 (IDLE không phát SSE), M8 (env thiếu TMPDIR/CA), M10 (throttle `/ai/runtimes`, quan trọng hơn khi thành viên cũng gọi), M11, M12, M4, M5.
3. Rebuild UI trong Figma (trang 02).
4. UAT các đợt cũ: K2/K3/K4/K13; luồng upload PDF/PPTX → thumbnail; Capture/OCR; thử key thật cho 4 provider; Apple Intelligence (Đợt 5); entitlement PCC và DeepSeek (Đợt 6).
5. Đo ingest 30 trang, matching top-1/top-3 và chất lượng thẻ theo `trace.md`.
