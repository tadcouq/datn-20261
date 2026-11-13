# StudySnap — trạng thái sẵn sàng MVP

Ngày rà soát gần nhất: **31/10/2026**.

## Kết luận

StudySnap **chưa sẵn sàng nghiệm thu là MVP iPhone-first hoàn chỉnh** theo vòng:

> Đăng nhập → Course/Week → PDF/PPTX → Capture/OCR → xác nhận slide → Card AI nháp → duyệt → ôn tập.

Hai lớp hiện cùng tồn tại:

1. **Baseline v1 photo-first:** camera, thư viện ảnh local, lịch ôn Photo, progress và reminder. Lớp này giữ nguyên, chạy song song. Social/Group (nhóm mời, chia sẻ ảnh, báo cáo vi phạm) đã gỡ ở Đợt 8.2. Từ Đợt 8.3 tab Chụp không còn lưu ảnh tự do; ảnh cũ vẫn xem ở Cài đặt → Thư viện ảnh cũ.
2. **Lát cắt v2 đang triển khai:** auth bắt buộc, Course/Week, Deck ingest server, Slide, text matcher, Capture + Vision OCR + xác nhận slide, Card AI nháp + BYOK.

Course/Week/Deck/Slide và Capture/OCR/xác nhận slide (Đợt 2) đã có code và test tự động; các lỗi đã biết K1–K13 đã xử lý ở Đợt 0, còn chờ UAT thiết bị. Card AI nháp + BYOK (Đợt 3) đã có API, worker, màn Cài đặt AI provider và Draft inbox; còn chờ thử key thật và UAT. Ôn Card (Đợt 4) đã có `GET /cards/due`, `POST /reviews/sync`, cache + outbox SQLite v9 và màn ôn thẻ ở tab Ôn tập; còn chờ UAT offline. Apple Intelligence on-device (Đợt 5) đã có provider `APPLE_ON_DEVICE`, module Swift `apple-llm` và runner trên iPhone; còn chờ UAT trên iPhone hỗ trợ Apple Intelligence. Đợt 6 thêm `APPLE_PCC` (Apple Intelligence trên Private Cloud Compute, chờ Apple cấp entitlement) và `DEEPSEEK` (BYOK); app build bằng Xcode 27.2 và đã chuyển sang UIScene life cycle mà iOS 27 bắt buộc. Đợt 7 thêm gia sư AI qua Claude Code CLI trên server (self-host; admin luôn dùng được, thành viên khi chủ host mở công tắc và tự bật trong app, xem Đợt 8.1), trang quản trị web `/admin` có đăng nhập Claude trên trình duyệt, và màn gia sư trong app; đã smoke với Claude thật, còn chờ UAT trên thiết bị.

## Quyết định phạm vi (31/10/2026)

| Chủ đề | Quyết định |
|---|---|
| OCR Capture | Chỉ Apple Vision on-device. Server chỉ nhận OCR text; không server OCR fallback, không upload ảnh Capture. |
| AI provider | Người dùng chọn Anthropic (Claude), OpenAI, OpenAI-compatible hoặc Google Gemini bằng key riêng; có provider hệ thống mặc định. Bắt buộc mã hoá key và SSRF guard. |
| Đăng nhập provider (01/11/2026) | Claude và Gemini giữ API key: Anthropic cấm app bên thứ ba dùng OAuth/hạn mức gói Claude (02/2026); Google không có OAuth tính vào gói AI Pro/Ultra. Màn cài đặt có link “Lấy API key”. OpenAI “Sign in with ChatGPT” khả thi nhưng app có server gọi LLM phải xin client ID (`oaiapp_…`); chưa code tới khi có client ID. |
| Xác nhận slide | Không tự gắn; luôn chọn slide hoặc `NONE`; tối đa 4 ứng viên. |
| Hoãn post-MVP | iOS Share Extension, migration Photo v1 sang Card, OCR trang PDF scan, Highlight/StudyNote, Course Pack, Android, fallback chain provider. |
| Quality gate | Là mục tiêu để đo và báo cáo trên dataset nhỏ, không chặn phát triển. |

## Bằng chứng tự động hiện tại

- Client: 111 test và TypeScript typecheck sạch.
- Server: 267 test và TypeScript typecheck sạch.
- Module `vision-ocr` (Swift) đã build trong bản Release iOS (Xcode 26.3) và cài chạy được trên iPhone 15 Pro; chức năng OCR chưa UAT.
- Expo web export và public config đã chạy.
- Stack Docker local (`studysnap-local`, profile `app`) chạy API + deck-worker: `/v1/health/ready` báo database/redis/storage `up`; `/status` báo `overall: ok`, worker thấy LibreOffice 7.4.7.2 và Poppler 22.12.0; 4 migration đã áp.
- Đăng ký (201), email trùng (409 `AUTH_EMAIL_EXISTS`), đăng nhập seed (200) và xoá tài khoản đã gọi thử trên API local.
- PDF một trang đã từng ingest qua Docker worker thành Deck `READY` và tạo Slide/object.
- OpenAPI v0.2.0 mô tả Course/Deck/Slide/Job/Capture/Card/AI provider/Review; mọi endpoint v2 đã có code.
- Smoke Docker Đợt 3 (provider hệ thống `FAKE`): `/me/ai-provider` GET, test, PUT base URL nội bộ → 422 `AI_BASE_URL_UNSAFE`, PUT key → chỉ trả `last4`, test key giả → `AI_PROVIDER_AUTH_FAILED`, DELETE 204; tạo thẻ trước khi xác nhận → 409, sau xác nhận → 2 thẻ nháp, Accept kèm sửa đặt lịch +1 ngày, Reject thẻ đã Accept → 409 `CARD_INVALID_TRANSITION`, tạo lại → 202; log không chứa key.
- Smoke Docker Đợt 4: `/reviews/sync` lần đầu `accepted=1` kèm lịch mới, gửi lại `duplicates=1`, thẻ lạ `skipped=1`, `reviewedAt` ở tương lai → 422, thiếu `nextReviewAt` → 422, `/cards/due?limit=11` → 422, không token → 401; thẻ đến hạn có trong `/cards/due`.
- Simulator (Release, iPhone 16 Pro, 01/11/2026): mở app thì sync nạp thẻ `ACCEPTED` vào `card_cache`; ôn một thẻ (“Nhớ”, độ tự tin 4) thì event lên server sau ~14 ms, cache đổi sang bước 1, hạn +3 ngày, outbox trống.

Các bằng chứng trên không thay thế UAT iPhone hoặc kiểm thử integration contract đầy đủ.

## Lỗi đã biết (rà soát code 31/10/2026, đã xử lý ở Đợt 0)

Branch `v2-fix-known-bugs`. Mỗi lỗi có test tự động, trừ các mục chỉ kiểm chứng được trên thiết bị (ghi rõ bên dưới).

| Mã | Lỗi | Cách sửa | Bằng chứng | Trạng thái |
|---|---|---|---|---|
| K1 | API trả Deck `UPLOADED` nhưng CHECK SQLite là `UPLOADING` | `DECK_STATUSES` dùng chung (`client/src/domain/deck-status.ts`); migration v6 dựng lại `deck_cache` với CHECK sinh từ danh sách này | `client/src/db/user-scoped-data.test.ts` (SQLite thật qua `node:sqlite`) | FIXED |
| K2 | Logout/refresh thất bại không publish `false` cho auth gate | `clearSession()` (native và web) luôn gọi `publishAuthState(false)` | Typecheck; cần UAT thiết bị | FIXED, chờ UAT |
| K3 | Logout/xoá tài khoản không xoá cache v5 và queue | `client/src/auth/local-account-data.ts`: chờ queue rảnh, xoá mọi bảng theo tài khoản và file upload; lưu `sessionOwnerUserId`, đăng nhập user khác thì xoá trước | `user-scoped-data.test.ts` | FIXED, chờ UAT |
| K4 | File chọn từ picker chỉ lưu URI cache | `client/src/platform/deck-upload-storage.ts` copy vào `documentDirectory/deck-uploads/`, xoá khi upload xong | Typecheck; cần UAT kill app | FIXED, chờ UAT |
| K5 | `processDeckUploadQueue` chạy chồng | `client/src/queue/single-flight.ts` | `single-flight.test.ts` | FIXED |
| K6 | Slide của cả Week gán cho mọi Deck | API trả `deckId`; client lọc bằng `slidesOfDeck` | `server/src/slides/slides.service.test.ts`, `client/src/domain/deck-slides.test.ts` | FIXED |
| K7 | Tạo Course gọi `replaceCourseCache([course])` | `upsertCourseCache(course)` | Typecheck | FIXED |
| K8 | Week hiện tại tính theo UTC | `resolveCurrentWeekIndex` tính theo `Asia/Ho_Chi_Minh` | `server/src/courses/course-week.test.ts` | FIXED |
| K9 | Job treo `RUNNING`; lần thử giữa báo `FAILED` | Lần thử tạm thời về `QUEUED`; chỉ lần cuối `FAILED`; lỗi tất định dùng `UnrecoverableError`; worker reconcile job mồ côi lúc khởi động (`DECK_JOB_LOST`) và job stalled (`DECK_WORKER_STALLED`) | `server/src/jobs/deck-ingest.processor.test.ts` | FIXED |
| K10 | `soffice` dùng chung profile | `-env:UserInstallation=file://<tmpdir>/lo-profile` mỗi job | `deck-ingest.processor.test.ts` | FIXED |
| K11 | `/health/ready` chỉ kiểm DB; compose thiếu `depends_on: redis` | Ready kiểm PostgreSQL, Redis, MinIO (timeout 2s, 503 `DEPENDENCY_UNAVAILABLE`); thêm `depends_on` | `server/src/health/health.controller.test.ts` | FIXED |
| K12 | Xoá tài khoản không xoá object | `StorageService.deletePrefix('users/<id>/')` | `auth.service.test.ts`, `storage.service.test.ts` | FIXED |
| K13 | Thumbnail `<Image uri>` không kèm header auth | Không cần sửa code: `thumbnailUrl` là presigned URL ký với `S3_PUBLIC_ENDPOINT`. Điều kiện: endpoint này phải truy cập được từ thiết bị (production: `https://${MEDIA_DOMAIN}`; local: IP LAN, không dùng `localhost`) | Đọc code `SlidesService` | NO CHANGE, chờ UAT |

Lỗi nhỏ đã sửa: Multer 413 trả `DECK_TOO_LARGE` và đọc giới hạn từ `MAX_DECK_UPLOAD_BYTES`; `GET /jobs/{id}` không còn trả `idempotencyKey`; bỏ N+1 khi list Deck; glob test được quote ở cả client và server.

Ba lỗi còn mở sau Đợt 0 đã sửa ngày 01/11/2026:

| Mã | Lỗi | Cách sửa | Bằng chứng | Trạng thái |
|---|---|---|---|---|
| K14 | 401 làm job Deck/Capture `blocked` vĩnh viễn (`next_attempt_at` = 9999) | Disposition `auth` cho 401: job `failed` + backoff; `claimLocalDataFor` gọi `resumeFailedQueueJobs` đưa mọi job `failed` (và xác nhận chờ gửi) về hạn ngay; `_layout` chạy queue khi auth chuyển sang `true` | `client/src/queue/deck-upload-policy.test.ts` | FIXED |
| K15 | Deck `FAILED` không upload lại được (unique `weekId + fileHash`), không có retry | `POST /decks/{id}/retry` (202): update có điều kiện `FAILED → UPLOADED` (retry đồng thời chỉ tạo một job), `ProcessingJob` mới, enqueue; queue lỗi thì về `FAILED` + 503. Client: Deck `FAILED` hiện lỗi + nút “Thử lại” thay vì spinner vô hạn | `server/src/decks/decks.service.test.ts` (5 test); smoke test live: PDF hỏng → `FAILED` → retry 202, job mới → worker chạy lại | FIXED |
| K16 | Xác nhận Capture cần online | Outbox SQLite v8 (`confirm_pending`, `confirm_slide_id`, `candidates_json`): lựa chọn hiện ngay (optimistic), gửi liền nếu được, không thì capture queue gửi sau khi sync; chỉ hoàn tác khi server từ chối (4xx, ví dụ đã có thẻ duyệt). Gợi ý được cache để chọn slide khi offline; trước khi sync vẫn chọn được “Không thuộc slide” | `client/src/domain/capture-match.test.ts`; cần UAT offline trên thiết bị | FIXED, chờ UAT |

## Trạng thái theo lát cắt

| Phạm vi | Trạng thái | Còn thiếu trước nghiệm thu |
|---|---|---|
| Auth bắt buộc | Màn đăng nhập có tạo tài khoản, hiển thị máy chủ đang dùng; Cài đặt trước đăng nhập (ngôn ngữ, giao diện, Dev mode đổi URL API) | UAT login/đăng ký/logout/đổi tài khoản trên thiết bị |
| Vận hành server | `scripts/setup-server.sh local\|production\|native`; image fail build nếu thiếu LibreOffice/Poppler; trang `/status` (dịch vụ, worker heartbeat + version tool, queue, migration) — xem `docs/deployment.md` | Chạy thử `production` trên VPS Linux thật với domain |
| Course/Week | Có client/server/cache | Integration test với API thật |
| PDF/PPTX Files picker | Có code; retry Deck `FAILED` (K15) | App-kill/restart/offline UAT |
| Deck ingest worker | PDF E2E đã có | PPTX, failure fixtures, đo 30 trang, chạy thử kill worker |
| Slide browser | Grid thumbnail cơ bản | UAT thumbnail trên thiết bị (K13); viewer |
| Capture gắn Week | Có API (`CapturesModule`, idempotency) và outbox SQLite v7 | UAT kill app/offline ≥5 lần |
| OCR Apple Vision | Có Expo module `client/modules/vision-ocr` (Swift, `VNRecognizeTextRequest`, vi/en) | Build dev client `expo run:ios`; đo trên ảnh rõ/mờ/loá |
| Xác nhận match/`NONE` | Có API confirm và màn `captures/[captureId]` (1 gợi ý + 3 lựa chọn + “Không thuộc slide”); match lại khi Deck READY; xác nhận offline qua outbox (K16) | UAT (cả offline); đo top-1/top-3 trên dataset ~20 ảnh |
| AI provider (BYOK) | `LlmPort` + 4 adapter, key AES-256-GCM write-only, SSRF guard, endpoint test; màn Cài đặt → AI tạo thẻ (`app/ai-provider.tsx`) | Thử key thật cho Anthropic/OpenAI/OpenAI-compatible/Gemini |
| Card AI nháp | Processor `CARD_GENERATION` (1–3 thẻ, `sourceQuote`, `SUSPECT`, khử trùng trong Week); Draft inbox ở tab Card (Accept, Sửa + Accept, Bỏ, Thử lại) | UAT trên Simulator/thiết bị; đo tỉ lệ thẻ được Accept; hiện ảnh Slide/Capture trong inbox |
| Review Card | `GET /cards/due`, `POST /reviews/sync` (idempotent theo `deviceEventId`, lịch theo event mới nhất); client cache thẻ `ACCEPTED` + outbox (SQLite v9), tính lịch 1/3/7/14 ngày trên máy nên ôn được offline; tab Ôn tập: thẻ trước, ảnh v1 sau; nhắc ôn đếm cả thẻ | UAT offline → online trên thiết bị; ôn trên 2 máy cùng tài khoản |

## Nhật ký tiến độ

### 31/10/2026

Branch `v2-capture-ocr` (chưa push lên remote, người dùng tự push).

| Commit | Nội dung |
|---|---|
| `34f03dc`, `6829981`, `6ece669`, `b0a80ee` | Đợt 2: Captures API, Vision OCR + màn xác nhận slide, cập nhật docs, track nguồn native `vision-ocr` |
| `7da83c1` | `docker-compose.yml` thêm service `api` và `deck-worker` (profile `app`) để thử trên iPhone qua LAN |
| `14154ea` | Màn đăng nhập có tab Tạo tài khoản, hiển thị máy chủ đang dùng, nút Cài đặt trước đăng nhập (`client/app/auth-settings.tsx`: ngôn ngữ, giao diện, Dev mode đổi URL API) |
| `58f416c` | Trang `/status` và `/status.json` (ngoài prefix `/v1`, bảo vệ bằng `STATUS_PAGE_TOKEN`); worker probe LibreOffice/Poppler và gửi heartbeat Redis; Docker build fail nếu thiếu tool |
| `45fd779` | `scripts/setup-server.sh local\|production\|native`, `scripts/install-deck-tools.sh`, `deploy/.env.production.example` (trước bị `.gitignore` chặn dù README có nhắc), `docs/deployment.md` |

Bản cài trên thiết bị:
- iPhone 15 Pro dùng bundle `app.studysnap.mobile.widgets` (Personal Team, không widget, không Push), API `http://192.168.1.3:3000/v1`.
- IPA để ngoài repo tại `../studysnap-ipa/`: `StudySnap-unsigned.ipa` có widget, dành cho người tự ký; `StudySnap-personal-team-signed.ipa`.

Câu hỏi đã trả lời: có nên tách repo client/server sau khi hoàn thiện không. Kết luận là giữ monorepo tới khi bảo vệ xong. Nếu tách thì làm theo thứ tự:
1. Chốt OpenAPI làm nguồn sự thật, client sinh type từ đó.
2. Viết lại `server/Dockerfile` (đang copy lockfile, `patches/`, `tsconfig.base.json` của monorepo), sửa compose/`deploy/`/`scripts/`.
3. Tách CI, dùng `git filter-repo` để giữ lịch sử.

### Bắt đầu phiên tiếp theo

1. Push branch: `git push -u origin v2-capture-ocr` (HTTPS trong phiên agent không có credential).
2. Khởi động server local: `scripts/setup-server.sh local`, rồi mở `http://<IP-LAN>:3000/status` để xác nhận `overall: ok`.
3. UAT nhanh trên iPhone 15 Pro: đăng ký tài khoản mới, logout rồi login seed, đổi máy chủ ở Cài đặt khi chưa đăng nhập, upload PDF/PPTX, chụp slide (OCR) và xác nhận.
4. Bắt đầu **Đợt 3 — Card AI + BYOK**: `LlmPort` + 4 adapter (Anthropic, OpenAI, OpenAI-compatible, Gemini), lưu key AES-256-GCM, SSRF guard cho base URL, endpoint test, processor `CARD_GENERATION` (1–3 card, `sourceQuote`, `SUSPECT`), Draft inbox trên client.
5. ~~Ba lỗi còn mở (401 `blocked` vĩnh viễn, retry Deck `FAILED`, confirm Capture cần online)~~: đã sửa 01/11/2026, xem K14–K16.

### 01/11/2026

| Commit | Nội dung |
|---|---|
| `bfc969b` | K14: 401 tạm dừng job thay vì chặn vĩnh viễn; đăng nhập lại thì chạy tiếp |
| `484b392` | K15 server: `POST /decks/{id}/retry` + OpenAPI |
| `a22b8c6` | K15 client (nút Thử lại cho Deck `FAILED`) và K16 (outbox xác nhận Capture, SQLite v8) |

Kiểm chứng: client 67 test, server 80 test, typecheck sạch, redocly lint hợp lệ (2 warning cũ ở health), smoke test retry trên stack Docker local.

**Hướng UX/UI (hội ý 01/11/2026).** Làm logic trước, đánh bóng giao diện sau Đợt 4. Khung điều hướng và bộ component phải chốt trước Đợt 3, để các màn mới không phải làm lại.
- Tab bar có 5 tab, mỗi tab có icon SF Symbols (`expo-symbols`): Chụp · Môn học · Card · Ôn tập · Tiến độ.
- Nút Cài đặt đổi thành icon bánh răng.
- Thư viện ảnh v1 chuyển vào Cài đặt > "Thư viện ảnh cũ" (`app/library.tsx`).
- Tab Card tạm hiện trạng thái trống. Draft inbox của Đợt 3 sẽ đặt ở tab này.
- Bộ component dùng chung nằm trong `client/src/components/ui/`: `Button`, `Card`, `ListRow`, `StatusBadge`, `EmptyState`, `Icon`. Màn mới của Đợt 3–4 dùng bộ này.
- Việc để lại cho đợt đánh bóng:
  - Tab Chụp vẫn mặc định chụp ảnh v1, chế độ chụp slide chỉ là nút phụ.
  - Các màn cũ còn style viết thẳng trong màn hình.
  - Thư viện cũ chưa căn safe area dưới.

**Đợt 3 — Card AI + BYOK (01/11/2026).**

| Commit | Nội dung |
|---|---|
| `0d432e6` | Server: `LlmPort` + 4 adapter, `/me/ai-provider`, key AES-256-GCM, SSRF guard, processor `CARD_GENERATION`, `/cards` API, migration `card_generation_byok`, OpenAPI |
| `97bd7c4` | `CardGeneration` kèm Week để inbox nhóm được job đang chạy/lỗi |
| `2046081` | Màn Cài đặt AI provider, Draft inbox ở tab Card, i18n tiếng Anh |
| `c12437c` | Login không báo nhầm lỗi lưu phiên (Keychain) thành “không kết nối máy chủ” |
| `a380f06` | Tab Card hiện provider + model đang dùng ở chân màn hình; link “Lấy API key” cho Anthropic/OpenAI/Gemini |

Kiểm chứng: client 76 test, server 125 test, typecheck sạch, redocly lint hợp lệ, smoke Docker (xem Bằng chứng tự động). Từ Đợt 3, thử app trên iOS Simulator (bản Release, iPhone 16 Pro) thay vì cài iPhone; IPA signed/unsigned vẫn đóng gói vào `../studysnap-ipa/`.

**Đợt 4 — Ôn Card (01/11/2026).** Commit: xem `git log` nhánh `v2-ai-test` (server reviews + OpenAPI, client ôn thẻ, docs).

- Server: `ReviewsService.sync` kiểm `reviewedAt` (không quá 5 phút ở tương lai), `nextReviewAt` (sau `reviewedAt`, tối đa 366 ngày), `forgot` thì `stepAfter = 0`; bỏ qua (`skipped`) event của thẻ không thuộc user, không `ACCEPTED` hoặc Course đã lưu trữ.
- Client gửi kèm `nextReviewAt` vì khoảng ôn có thể tuỳ chỉnh trên máy; server lưu lịch đó thay vì tự tính lại.
- Giới hạn đã biết:
  - Event ôn chưa sync sẽ mất khi logout. Logout chờ lượt sync đang chạy xong rồi mới xoá dữ liệu.
  - Cache lấy tối đa 500 thẻ `ACCEPTED` (giới hạn của `GET /cards`).
  - Mỗi phiên ở tab Ôn tập tối đa 10 mục (thẻ trước, ảnh v1 sau), đọc từ cache trên máy. `GET /cards/due` (tối đa 10) chưa dùng trong app, để dành cho widget/nhắc ôn.
  - `details` của lỗi 422 rỗng khi lỗi nằm trong mảng lồng nhau (giới hạn cũ của `exceptionFactory`).
- Dev mode có nút “Đưa thẻ về đến hạn” (Cài đặt nhà phát triển) để thử luồng ôn mà không phải chờ.

Kiểm chứng: client 81 test, server 130 test, typecheck sạch, redocly lint hợp lệ (2 warning cũ), smoke Docker và Simulator (xem Bằng chứng tự động).

**Đợt 5 — Apple Intelligence on-device (01/11/2026).** Commit: xem `git log` nhánh `v2-ai-test`.

- Quyết định: thêm provider `APPLE_ON_DEVICE` (FoundationModels, iOS 26+). Không key, miễn phí, chữ slide/OCR không rời iPhone. Lựa chọn chỉ bật khi `SystemLanguageModel.default.availability == .available`; máy không hỗ trợ thấy chip bị khoá kèm lý do (iOS cũ, máy không đủ điều kiện, chưa bật Apple Intelligence, model đang tải).
- Luồng đảo chiều: confirm Capture tạo job `CARD_GENERATION` với `runsOnDevice = true`, không xếp hàng worker. iPhone đọc `GET /captures/:id/card-source`, chạy model với guided generation (`@Generable`, tối đa 3 thẻ, temperature 0.3), rồi `POST /captures/:id/cards/drafts`. Server vẫn chạy `finalizeCards` (trích dẫn không khớp → `SUSPECT`, khử trùng trong Week), lưu `generator = APPLE_ON_DEVICE:apple-on-device`, `promptVersion = cards-v1-device`. Lỗi model gửi kèm mã `APPLE_AI_*` → job `FAILED`, inbox hiện “Thử lại”.
- Runner chạy khi mở app, khi app active, sau confirm và mỗi lần poll tab Card (single-flight, lần lượt từng job). Job on-device không bị sweeper đánh lỗi “worker stalled”.
- Giới hạn: model ~3B, context 4K token chung cho instructions, nguồn và câu trả lời, nên nguồn được cắt ~4000 ký tự (60% slide, 40% OCR). Tiếng Việt từ iOS 26.1. Chỉ sinh khi app mở: đóng app thì job chờ tới lần mở sau. Chất lượng thấp hơn model lớn, cần đo tỉ lệ Accept.
- PCC (`PrivateCloudComputeLanguageModel`) đã làm ở Đợt 6.

Kiểm chứng: client 90 test, server 137 test, typecheck sạch, redocly lint hợp lệ; smoke Docker (PUT `APPLE_ON_DEVICE` trả `keyLast4 = null`; test → 409 `AI_PROVIDER_ON_DEVICE`; job `QUEUED` + `runsOnDevice`; nộp 2 thẻ → 1 `OK`, 1 `SUSPECT`; nộp lại → 409 `CARD_GENERATION_STALE`; nộp lỗi → `FAILED`). Simulator iOS 18.6: app mở bình thường (FoundationModels weak-link), chip Apple bị khoá với lý do “Cần iOS 26”. Model thật trên macOS 26.4 với prompt của app: 3 thẻ tiếng Việt, trích dẫn nguyên văn, 4,4 s.

**Đợt 6 — Apple Intelligence qua PCC và DeepSeek (03/11/2026).** Toolchain: Xcode 27.2, SDK iOS 27.2. Commit: xem `git log` nhánh `v2-ai-test`.

- `APPLE_PCC` là lựa chọn riêng, tách khỏi “trên máy”, để người dùng biết chữ có rời iPhone hay không và thẻ ghi rõ generator (`APPLE_PCC:apple-pcc`, `promptVersion = cards-v1-pcc`) khi so sánh chất lượng.
- Dùng chung luồng của Đợt 5: job `runsOnDevice`, iPhone đọc `card-source` (nay có `runtime: ON_DEVICE | PCC`), chạy `LanguageModelSession(model: PrivateCloudComputeLanguageModel())` với cùng `@Generable`, rồi nộp drafts kèm `runtime`. Server từ chối drafts có `runtime` khác lựa chọn Apple đang lưu (409 `CARD_GENERATION_STALE`). Nguồn được cắt ~16.000 ký tự (on-device: 4.000).
- Lỗi PCC: hết hạn mức ngày → `APPLE_PCC_QUOTA` (kèm thời điểm reset nếu có), lỗi mạng/dịch vụ → `APPLE_PCC_UNAVAILABLE`; lỗi model chung dùng lại mã `APPLE_AI_*`. Hạn mức không phải lỗi cấu hình nên inbox hiện “Thử lại”.
- Chip PCC chỉ bật khi `PrivateCloudComputeLanguageModel().availability == .available`; dưới iOS 27, máy không đủ điều kiện, hệ thống chưa sẵn sàng hoặc app chưa có quyền thì bị khoá kèm lý do.
- Điều kiện của Apple (developer.apple.com/private-cloud-compute): tài khoản thuộc App Store Small Business Program, dưới 2 triệu lượt tải lần đầu, và được cấp managed entitlement PCC. Miễn phí, có giới hạn theo ngày; được thử qua TestFlight/ad hoc. Checklist khi cần bật:
  1. Tham gia Apple Developer Program (trả phí) và App Store Small Business Program.
  2. Gửi form xin quyền Private Cloud Compute.
  3. Khi được cấp: bật capability cho App ID `app.studysnap.mobile`, thêm khoá entitlement vào `StudySnap.entitlements` (qua config plugin), tạo lại provisioning profile.
  4. Build lại, chạy UAT trên iPhone iOS 27.
- `DEEPSEEK`: BYOK, host cố định `https://api.deepseek.com/chat/completions` (không qua base URL tuỳ chỉnh), JSON mode, `thinking: disabled`, model mặc định `deepseek-flash`. Màn cài đặt ghi rõ dữ liệu đi tới máy chủ DeepSeek đặt tại Trung Quốc. Có thể dùng làm provider hệ thống (`AI_SYSTEM_PROVIDER=DEEPSEEK`).
- iOS 27 dừng app build bằng SDK 27 nếu chưa dùng UIScene life cycle. Plugin `client/plugins/with-scene-lifecycle.js` đăng ký `EXExpoAppSceneDelegate` (có sẵn trong Expo 57) trong Info.plist và để scene delegate tạo window, AppDelegate chỉ giữ React Native factory.

Kiểm chứng: client 95 test, server 143 test, typecheck sạch, redocly lint hợp lệ (2 warning cũ). Smoke Docker:
- `DEEPSEEK` với key giả gọi thật tới `api.deepseek.com` → `AI_PROVIDER_AUTH_FAILED` (527 ms), `baseUrl` gửi kèm bị bỏ qua.
- `APPLE_PCC`: `keyLast4 = null`, test → 409; job `QUEUED` + `runsOnDevice`; `card-source` trả `PCC`/`cards-v1-pcc`; nộp với `runtime: ON_DEVICE` → 409 `CARD_GENERATION_STALE`; nộp với `PCC` → thẻ `OK`, `APPLE_PCC:apple-pcc`; nộp `APPLE_PCC_QUOTA` → job `FAILED`.

Simulator (build Release bằng Xcode 27.2): trước khi chuyển sang UIScene, app crash ngay khi mở trên iOS 27.2 (`UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`); sau khi thêm plugin, app mở tới màn đăng nhập trên iOS 27.2 và chạy bình thường trên iOS 18.6. Trên iOS 18.6, deep link `studysnap://ai-provider` mở đúng màn (qua scene delegate): có chip DeepSeek, hai chip Apple bị khoá với lý do “Cần iOS 26” và “Cần iOS 27”. Chưa kiểm được trạng thái chip trên iOS 27.2 vì Simulator chưa đăng nhập (không có công cụ chạm).

**Đợt 7 — Gia sư AI qua Claude Agent và trang quản trị (08–09/11/2026).** Spec `docs/superpowers/specs/2026-11-08-claude-tutor-design.md`, plan `docs/superpowers/plans/2026-11-08-claude-tutor.md`; vận hành ở `docs/deployment.md` §4 (trang `/admin`) và §6 (Claude Agent).

- Server chạy `claude -p` (stream-json, Claude Code CLI 2.1.311 cài trong image) cho mỗi buổi học. Tool của gia sư (`probe`, `probe_done`, `plan_init`, `explain`, `quiz`, `mark_node`, `finish`) đi qua một MCP server ở loopback. Pha PROBE → PLAN → TEACH → DONE; `probe`/`quiz` chờ người học trả lời ngay trong lượt của CLI. Lịch sử lưu ở `tutor_events`; tiến trình con chết thì câu trả lời kế tiếp mở lại tiến trình và phát lại lịch sử.
- Quyền hai tầng (Đợt 8.1, thay cho "chỉ admin" của bản đầu): tắt mặc định (`CLAUDE_AGENT_ENABLED`); admin (`ADMIN_EMAILS`) luôn được mở; thành viên chỉ được mở khi chủ host bật công tắc "Cho thành viên dùng gia sư Claude" trong `/admin` (bảng `server_settings`, ghi audit `CLAUDE_ACCESS_CHANGED`), rồi mỗi người tự bật trong Cài đặt (`PUT /v1/me/tutor`, `User.tutorOptIn`, mặc định tắt). Tạo buổi mới cần cả hai (403 `TUTOR_NOT_OFFERED` / `TUTOR_NOT_ENABLED`); host tắt công tắc thì buổi đang dở vẫn xem, trả lời, kết thúc được. Không giới hạn mức dùng. Nếu mở cho thành viên mà server đang dùng đăng nhập gói Claude (không phải `ANTHROPIC_API_KEY`), `/admin` chỉ cảnh báo (điều khoản của Anthropic), code không chặn; nên dùng `ANTHROPIC_API_KEY`.
- Trang `/admin` (HTML/JS tĩnh, CSP chặt) gồm 3 tab: Tổng quan, Claude Agent, Phiên gia sư (tab Báo cáo đã gỡ ở Đợt 8.2). Đăng nhập Claude: server chạy `claude auth login` không TTY, đưa link OAuth lên trang, admin dán mã. Login lưu trong volume `claude_home` (`CLAUDE_CONFIG_DIR`), giữ được sau khi restart. Đăng nhập/đăng xuất ghi audit log.
- Token và chi phí: tính theo từng lần gọi API (`message_delta`), chi phí lấy từ `total_cost_usd` của CLI cộng dồn qua các tiến trình con; phần bị cắt giữa lượt ước tính theo giá niêm yết (`pricing.ts`).
- CORS: request cùng origin với server (trang `/admin`) luôn được chấp nhận; origin lạ không còn làm server trả 500.
- App: thẻ **Gia sư AI** trên màn môn học (`client/app/courses/[courseId].tsx`, theo tuần đang chọn), chỉ hiện khi `/ai/runtimes` có Claude Agent (admin, hoặc thành viên khi host đã mở) và `ready`; người chưa bật thấy thẻ mời bật nhanh, và có dòng **Gia sư AI** (công tắc) trong Cài đặt. Màn `tutor/[sessionId]` đọc SSE bằng `expo/fetch`, tự nối lại kèm `Last-Event-ID`. Timeline gồm câu hỏi, câu trả lời, thẻ thăm dò, kế hoạch và bài giảng (markdown rút gọn, chip Slide/Ảnh mở slide được trích). Ô trả lời có lựa chọn hoặc ô tự gõ, mức tự tin 1–4 và phần suy nghĩ không bắt buộc; có nút Tiếp tục cho buổi tạm dừng và Kết thúc.

Kiểm chứng: server 237 test, client 106 test, typecheck sạch, redocly lint hợp lệ (2 warning cũ). Docker local:
- Đăng nhập Claude qua `/admin` (tài khoản pro): readiness `ready`; mã sai → CLI thoát mã 1 và báo lỗi rõ ràng; restart `api` vẫn `ready`; tài khoản thường → 403.
- Smoke API với Claude thật (sonnet): đi đủ PROBE → PLAN → TEACH và mọi tool; giảng lại khi người học trả lời sai; ngắt SSE rồi nối lại không trùng event; kết thúc thì không còn tiến trình `claude`. Kết thúc giữa lượt vẫn ghi được 29 677 / 2 037 token và $0.0373.
- Simulator iPhone 17 (iOS 27.2, build Release): thẻ Gia sư AI hiện cho admin. Màn gia sư (mở bằng deep link `studysnap://tutor/<id>`, trả lời qua API) nhận event trực tiếp qua SSE: câu thăm dò, lựa chọn, kế hoạch, bài giảng có chữ đậm/nghiêng/gạch đầu dòng và chip Slide 1, quiz kiểm tra, rồi thẻ "Bạn đã kết thúc buổi học"; buổi đó ghi 37 795 / 2 815 token, $0.051. Chưa chạm UI thật (không có công cụ chạm trên simulator).

Còn hoãn (minor từ review, chưa thấy xảy ra khi smoke):
- M1: `end()` lúc đang spawn có thể để tiến trình con sống tới hết thời gian chờ.
- M2: bridge MCP rò rỉ nếu ghi file tạm hoặc spawn lỗi.
- M3: map `lives`/`answerLocks` không dọn khi buổi học đã đóng.
- M4: một slide quá dài làm dừng việc đóng gói ngữ cảnh.
- M5: số `slide:N` có thể lệch sau respawn nếu deck thay đổi.
- M7: chuyển sang `IDLE` không phát event SSE (app chỉ thấy khi tải lại).
- M8: env của tiến trình con thiếu `TMPDIR`/`SSL_CERT_FILE`/`NODE_EXTRA_CA_CERTS`.
- M10: throttle của `/ai/runtimes` chặn cả những lần đọc không refresh.
- M11: câu trả lời đi vào kết nối MCP đã chết không có đường dự phòng.
- M12: so sánh idempotency của câu trả lời dùng `JSON.stringify`.

**Đợt 8.3 — Loại môn học và ảnh chụp gắn môn (12/11/2026).** Spec `docs/superpowers/specs/2026-11-12-server-scoped-features-design.md` mục 2–3.

- Server: enum `CourseMode` + `Course.mode` (migration `20261112110000_course_mode`, môn cũ thành `FULL`). `POST /courses` nhận `mode`; `TUTOR_FREE`/`PHOTO_NOTES` bỏ qua `totalWeeks`, `startDate` mặc định hôm nay (giờ Việt Nam) và có một tuần ẩn `Chung`. Mode không đổi được (không có API sửa). 409 `COURSE_MODE_UNSUPPORTED` khi upload deck vào môn không phải `FULL` hoặc tạo capture trong môn `TUTOR_FREE`. Capture của môn `PHOTO_NOTES` là `NONE` ngay khi tạo, không so khớp slide, và gọi sinh thẻ như sau khi xác nhận (OCR rỗng thì không có tác vụ).
- Gia sư theo mode: `FULL` như cũ; `PHOTO_NOTES` dùng mọi ảnh có chữ của môn (`NONE`/`CONFIRMED`), chưa có thì `TUTOR_WEEK_EMPTY`; `TUTOR_FREE` không cần tài liệu, prompt nói rõ không có nguồn và để `sources` rỗng. Respawn dựng lại cùng ngữ cảnh và prompt.
- App: form tạo môn có bộ chọn 3 loại (ẩn ngày bắt đầu và số tuần khi không phải `FULL`); `course_cache.mode` (SQLite v10, mặc định `FULL`). Màn môn học theo mode: `FULL` như cũ; `PHOTO_NOTES` có nút chụp, danh sách ảnh và thẻ Gia sư AI, không tuần/tài liệu; `TUTOR_FREE` chỉ thẻ Gia sư AI và các buổi trước. Thẻ gia sư đổi lời và mục tiêu mặc định theo mode.
- Tab Chụp chỉ còn luồng gắn môn: mở camera cho môn/tuần dùng gần nhất (môn `FULL` mặc định tuần hiện tại), nút trên camera để đổi môn/tuần; không có môn `FULL`/`PHOTO_NOTES` thì hiện lời mời tạo môn. Bỏ ô tên môn gõ tay, `save-capture.ts` và `createPhoto`; không còn dòng `photos` mới. Ảnh `PHOTO_NOTES` (cả khi tạo offline) nằm trong hàng đợi với trạng thái `NONE`, bỏ bước chọn slide và mở thẳng màn chi tiết ảnh.

Kiểm chứng: server 255 test, client 111 test, typecheck sạch. Migration chạy trên Postgres 16 tạm trong Docker: dòng `courses` có sẵn nhận `FULL`, `prisma migrate diff` không còn khác biệt. Chưa thử trên simulator/thiết bị (camera, Vision OCR) và chưa chạy buổi gia sư `TUTOR_FREE` với Claude thật.

**Đợt 8.4 — Chia sẻ môn học trong server (12/11/2026).** Spec `docs/superpowers/specs/2026-11-12-server-scoped-features-design.md` mục 4, phần "Thêm".

- Server: `Course.sharedWithServer` (mặc định tắt) và `ServerSetting.courseSharing` (mặc định bật), migration `20261112120000_course_sharing`. Chủ môn bật/tắt bằng `PATCH /courses/:courseId` (môn `TUTOR_FREE` trả 409 `COURSE_MODE_UNSUPPORTED`); `Course` trả thêm `sharedWithServer`. Module `shared`: `GET /shared/courses`, `/shared/courses/:courseId`, `/shared/weeks/:weekId/{decks,slides,cards}`, chỉ đọc, chỉ với môn đang chia sẻ, chưa lưu trữ, không phải `TUTOR_FREE`, của người khác và khi host cho phép; ngoài điều kiện đó là 404. Chỉ tài liệu `READY`, slide kèm thumbnail và thẻ `ACCEPTED`; không có ảnh chụp, OCR, buổi gia sư, lịch ôn, thẻ nháp. Điều kiện nằm ở một chỗ (`SharedService.sharedCourseWhere`).
- `/admin`: thẻ "Chia sẻ môn học trong server" ở tab Tổng quan (`GET`/`PUT /admin/sharing`, audit `COURSE_SHARING_CHANGED`).
- App: công tắc "Chia sẻ với thành viên trong server" ở màn môn `FULL`/`PHOTO_NOTES` (`course_cache.shared_with_server`, nối vào SQLite v10); tab Môn học có mục "Từ thành viên trong server" (ẩn khi rỗng) mở màn chỉ đọc `app/shared/[courseId].tsx` (tuần, tài liệu + thumbnail, thẻ đã duyệt). Chỉ hoạt động khi có mạng, không cache.

Kiểm chứng: server 267 test, client 111 test, typecheck sạch. Migration chạy trên Postgres 16 tạm trong Docker, `prisma migrate diff` không còn khác biệt. Chưa chạy với hai tài khoản thật hay trên simulator.

### Đợt 8 — kiểm chứng (12–13/11/2026)

Số liệu quan sát ngày 12–13/11/2026; mục "Chưa kiểm chứng" liệt kê những gì chưa làm.

**Tự động**
- Server 267 test, client 111 test, typecheck sạch cả hai.
- Ba migration của 8.2–8.4 đã áp từng cái bằng `prisma migrate deploy` trên Postgres 16 tạm trong Docker; `prisma migrate diff` không còn khác biệt với schema.
- Script dọn 8.2 chạy với MinIO tạm: xoá 3 object `groups/`, lần hai xoá 0, object `users/` không bị đụng tới.

**Stack Docker local** (container `studysnap-local-*`, build lại 12/11 từ code hiện tại)
- Cả 4 migration (`20261112090000_tutor_access`, `20261112100000_remove_groups_shares`, `20261112110000_course_mode`, `20261112120000_course_sharing`) đã áp trên database local có sẵn; `/v1/health/ready` 200.
- Smoke API trực tiếp với `owner@studysnap.local` (admin) và `member@studysnap.local`, tất cả PASS, không phát hiện lỗi server:
  - Sau migration, 7 môn cũ đều là `FULL`, thẻ đến hạn vẫn tải được.
  - Tạo môn theo mode: `FULL` có 3 tuần; `PHOTO_NOTES` và `TUTOR_FREE` không có ngày thì có đúng một tuần `Chung` (`totalWeeks` gửi lên bị bỏ qua); `FULL` không có ngày hoặc mode lạ → 422.
  - Ảnh chụp: `PHOTO_NOTES` → 201 với `NONE` (có và không có OCR text), gửi lại cùng khoá trả đúng capture cũ, cùng khoá khác payload → 409 `IDEMPOTENCY_KEY_REUSED`; `FULL` không có deck → `PENDING` như trước; `TUTOR_FREE` → 409 `COURSE_MODE_UNSUPPORTED`; upload deck vào `PHOTO_NOTES`/`TUTOR_FREE` → 409.
  - Quyền gia sư: host tắt công tắc → `/ai/runtimes` rỗng và tự bật → 403 `TUTOR_NOT_OFFERED`; bật công tắc → thành viên thấy `claudeAgent` `ready` và tự bật được; tạo phiên khi chưa tự bật → 403 `TUTOR_NOT_ENABLED`; tạo được một phiên thật trong môn `TUTOR_FREE` (phase PROBE) rồi kết thúc.
  - Chia sẻ: thành viên liệt kê và đọc được môn `FULL`, `PHOTO_NOTES` được chia sẻ và thẻ `ACCEPTED` của chủ môn, response không có email; endpoint chỉ dành cho chủ → 404 với thành viên; chia sẻ `TUTOR_FREE` → 409; bỏ chia sẻ → 404; host tắt công tắc → danh sách rỗng và 404, cờ theo môn được giữ, bật lại thì hiện lại.
  - `/v1/groups`, `/v1/admin/reports` → 404; đăng ký + tạo môn + `DELETE /auth/account` chạy được và token cũ sau đó bị 401; `/admin` và `/status` → 200.
- Migration SQLite phía client v1–v10 đã chạy thật trên database SQLite mới (qua stub của `expo-sqlite`): áp đủ, `course_cache` có `mode` và `shared_with_server`, ba bảng chia sẻ không còn.

**App**
- Bản Release cho simulator (iPhone 17, iOS 27.2) build và mở được; tab Chụp mở camera với nhãn môn ("Giải tích 3 · Tuần 1"), thanh tab có năm tab (không còn tab Nhóm). Chưa thao tác thêm gì trên giao diện.
- Cài đặt có nhãn phiên bản `năm.tháng.ngày.mã_commit` lấy từ `client/app.config.js` (giá trị sinh cho bản đó: `2026.11.12.c0ae6ba`); chưa nhìn thấy trên màn hình.

**Ghi chú vận hành.** Báo cáo "thao tác database trong app bị lỗi" của chủ dự án truy ra do container API local vẫn chạy image trước Đợt 8 (build 09/11); đã build lại. Sau khi kéo code Đợt 8 phải build lại image `api` và `deck-worker` để migration chạy trước khi dùng bản app mới (xem `docs/deployment.md`).

**Chưa kiểm chứng**
- Giao diện trên simulator hoặc thiết bị: form tạo môn với ba mode, bộ chọn môn ở tab Chụp, chi tiết ảnh chụp `PHOTO_NOTES`, thẻ tài khoản và công tắc gia sư trong Cài đặt, màn môn được chia sẻ, các công tắc `/admin` trên trình duyệt.
- Nâng cấp database app đang có dữ liệu v9 lên v10 (mới chạy trên database trống).
- Sinh thẻ cho ảnh chụp `PHOTO_NOTES` đầu-cuối: server tạo job `CARD_GENERATION` nhưng job nằm ở `QUEUED` với `runs_on_device = true` vì tài khoản thử dùng provider on-device; runner phía app chưa chạy.
- Deck/slide được chia sẻ với dữ liệu thật (các môn thử không có deck); số dòng còn lại sau khi xoá tài khoản; một buổi gia sư trọn vẹn trong `TUTOR_FREE` và `PHOTO_NOTES`; `redocly lint` contract.

**Còn mở (lỗi chữ, không phải tài liệu)**
- Ba chuỗi ở màn thẻ nháp và màn AI provider còn ghi "ảnh chụp slide", sai với môn `PHOTO_NOTES`.
- `/admin` không hiển thị phiên bản server (chỉ app có nhãn phiên bản).
- Bảy giả định thiết kế ở mục 6 của spec Đợt 8 đang chờ chủ dự án duyệt.

### Đợt 9 — sơ đồ lộ trình và trình quản lý DB (13/11/2026)

Số liệu là kết quả `pnpm test` trên nhánh `dot9-tutor-roadmap` ngày 13/11/2026; mục "Chưa kiểm chứng" liệt kê những gì chưa làm.

**Đã làm**
- Gia sư: pha `PREFS` giữa `PROBE` và `PLAN`. `ask_pref` (tối đa 4 lần mỗi phiên) hỏi điều kiện học dạng trắc nghiệm; `prefs_done` lưu điều kiện vào `TutorSession.preferences`, và `plan_init` bị từ chối khi chưa có.
- Lộ trình: tối đa 16 node, mỗi node có `summary`, `quizTarget` (1–3) và `quizAsked` (đếm câu `check` được chấp nhận). `finish` bị chặn khi còn node chưa có câu kiểm tra, trừ khi `early: true`. Migration `20261113090000_tutor_prefs_roadmap` thêm ba cột cho node và gán `preferences = '{}'` cho phiên cũ để không bị chặn.
- App: sơ đồ lộ trình trong màn gia sư (`client/src/features/tutor/PlanGraph.tsx`, dùng `react-native-svg` 15.15.4, thu/phóng bằng nút), thẻ chi tiết node, câu hỏi "Điều kiện học". Bố cục là hàm thuần `layoutPlan` ở client và bản riêng ở server, cùng bộ test mẫu.
- `/admin`: tab **Dữ liệu** duyệt mọi bảng qua `GET/PATCH/DELETE /admin/db/*`, chỉ sửa và xoá các cột/bảng nằm trong chính sách, không có SQL tự do, mọi thay đổi ghi `AuditLog`. Chi tiết phiên gia sư có sơ đồ SVG chỉ đọc và bảng điều kiện học.

**Tự động**
- Server 297 test, client 122 test, pass toàn bộ.
- Lưu ý: mốc trong spec là server 267 và client 111; server hiện 297 vì đã thêm test cho pha PREFS, lộ trình và trình DB.

**Chưa kiểm chứng**
- Docker build của `api` và `deck-worker` với code Đợt 9.
- Migration `20261113090000_tutor_prefs_roadmap` trên Postgres thật (chưa chạy `prisma migrate deploy` trên database có dữ liệu).
- App: sơ đồ lộ trình trên simulator, và toàn bộ buổi học qua các pha PROBE → PREFS → PLAN → TEACH → DONE. Cần build lại app vì `react-native-svg` là dependency native mới, rồi đóng gói lại IPA.
- `/admin` trên trình duyệt: tab Dữ liệu (lọc, sắp xếp, sửa, xoá kèm cảnh báo cascade) và sơ đồ trong chi tiết phiên.
- Pha PREFS với Claude thật: chất lượng câu hỏi, việc Claude đủ số câu `quizTarget`, và việc `finish` bị chặn đúng lúc.
- `redocly lint` cho `contracts/openapi.yaml`: chưa chạy.

**Cần làm trước khi dùng**
- Build lại image `api` và `deck-worker` để migration chạy (xem `docs/deployment.md`), và build lại app.
- Chủ dự án duyệt sáu giả định ở mục 9 của spec Đợt 9 (trần 16 node, chặn `finish`, admin không xoá User, node/event/audit chỉ đọc, phiên cũ không buộc qua PREFS, zoom bằng nút).

### Đợt 10 — runtime gia sư Codex, lộ trình ngoài khung chat và tab Môn học (13/11/2026)

Số liệu là kết quả `pnpm test` trên nhánh `dot10-tutor-runtimes` ngày 13/11/2026; mục "Chưa kiểm chứng" liệt kê những gì chưa làm.

**Đã làm**
- Runtime gia sư: registry `server/src/ai/tutor-runtime/` với hai runtime `CLAUDE_CLI` (bọc code Claude cũ, không đổi hành vi) và `CODEX_CLI` (`server/src/ai/codex-cli/`, mỗi lượt một `codex exec`, tiếp nối bằng `exec resume`). `ServerSetting.tutorRuntime` là runtime mặc định cho cả server (migration `20261113100000_tutor_runtime`); mỗi phiên giữ runtime lúc bắt đầu, phiên cũ không đổi runtime khi tiếp tục.
- `/admin`: tab **Gia sư AI** (đổi tên từ "Claude Agent") có một thẻ cho mỗi runtime: trạng thái, đăng nhập, đăng xuất, **Đặt làm mặc định** (runtime chưa ready bị từ chối 400). API `admin/runtimes*` thay `admin/claude*`; các route cũ vẫn chạy như alias của `CLAUDE_CLI`. Bảng phiên gia sư có cột runtime.
- App API: `GET /v1/ai/runtimes` thêm `tutor { runtime, label, status, optedIn }`; `GET /v1/tutor/sessions` nhận `courseId` và mỗi dòng có `runtime`, `weekId`, `weekTitle`, `plan { total, known, checked }`.
- App: màn tạo môn học riêng `courses/new`, tab Môn học chỉ còn danh sách và nút "Tạo môn học"; nút quay lại ghi "Quay lại" (`headerBackTitle` của root Stack); lộ trình hiện dạng sơ đồ thu nhỏ trên thẻ gia sư của tuần, khối "Lộ trình gia sư" trên màn môn học, và màn lộ trình toàn màn hình `tutor/plan/[sessionId]`. Thẻ gia sư hiển thị nhãn runtime lấy từ server, không cố định "Claude".
- Antigravity (`agy`): spike thất bại trên `agy` 1.0.13 (không có MCP theo lần gọi, không đầu ra máy đọc được, không đăng nhập headless). Không viết adapter, không có `AGY_CLI` trong `/admin`; xem `docs/antigravity-runtime-spike.md`.
- Docs: `contracts/openapi.yaml` thêm các route `admin/runtimes*`, `courseId` và các trường mới của `GET /v1/tutor/sessions`, `tutor` trong `GET /v1/ai/runtimes`; `README.md` và `docs/deployment.md` (§7 Codex, mục nâng cấp Đợt 10).

**Tự động**
- Server 328 test, client 126 test, pass toàn bộ. `pnpm typecheck` pass.
- Mốc trước đó: server 297, client 122.
- `redocly lint` không chạy: `@redocly/cli` không được cài sẵn trong repo và không tải thêm. YAML của `contracts/openapi.yaml` parse được.

**Đã kiểm chứng (trên máy chủ dự án, ngày 13/11/2026)**
- Image `api` và `deck-worker` build lại, `codex-cli` 0.163.0 có trong container.
- Migration `20261113100000_tutor_runtime` áp vào Postgres local.
- `GET /v1/admin/runtimes`: Claude ready và là mặc định; Codex enabled nhưng not-authenticated; đặt mặc định một runtime chưa ready trả 400.
- `GET /v1/tutor/sessions?courseId=` trả runtime, tên tuần và tiến độ lộ trình.
- Trên simulator iPhone 17 (iOS 27.2): tab Môn học có nút "Tạo môn học", màn tạo môn, nút "Quay lại", lộ trình toàn màn hình và khối "Lộ trình gia sư" trên màn môn học.
- `StudySnap-unsigned.ipa` đã đóng gói lại.

**Chưa kiểm chứng**
- Đăng nhập Codex bằng device code từ `/admin`: chưa ai nhập mã thật.
- Một buổi học thật chạy trên Codex (PROBE → PREFS → PLAN → TEACH), và chạy lại một buổi Claude để xác nhận không hồi quy.
- Thẻ lộ trình thu nhỏ trên màn tuần (thẻ gia sư của tuần) trên simulator.
- Tab "Gia sư AI" của `/admin` trên trình duyệt.
- `redocly lint` cho `contracts/openapi.yaml`.
- IPA ký personal team: chưa dựng lại, vẫn ngoài phạm vi.

**Cần làm trước khi dùng**
- Build lại image `api` và `deck-worker` để migration `tutor_runtime` chạy (xem `docs/deployment.md`, mục Nâng cấp lên Đợt 10); build lại app nếu dùng dev build.
- Nếu mở Codex hoặc Claude cho thành viên: dùng API key của nhà cung cấp thay cho đăng nhập gói cá nhân (cảnh báo đã nêu trong `docs/deployment.md`).
- Chủ dự án duyệt việc chọn runtime mặc định là lựa chọn cho cả server, và cảnh báo đăng nhập gói cá nhân cho thành viên.

## Gate tiếp theo

- UAT các lỗi K2/K3/K4/K13 trên thiết bị.
- Chạy luồng Course → Week → upload PDF/PPTX → READY → thumbnail trên API local thật.
- UAT Capture/Vision OCR/xác nhận trên dev build iPhone.
- Thử key thật cho 4 provider và UAT ôn Card offline → online trước khi dùng nhãn “MVP hoàn chỉnh”.
- UAT Đợt 5 trên iPhone 15 Pro trở lên (iOS 26.1+): chọn Apple Intelligence, chụp → xác nhận → thẻ nháp; đo tỉ lệ Accept so với provider ngoài.
- Đợt 6: xin entitlement PCC rồi UAT trên iPhone iOS 27; thử một key DeepSeek thật; UAT deep link và thông báo sau khi chuyển sang UIScene life cycle.
- Đợt 7: UAT một buổi gia sư trọn vẹn trên app (tới `finish`), cả khi mất mạng giữa chừng và khi app vào nền; đo chất lượng giảng và trích dẫn slide; xử lý các lỗi nhỏ còn hoãn (mục Đợt 7 ở trên).
- Đợt 8: làm các mục "Chưa kiểm chứng" ở trên (UAT giao diện ba mode, chia sẻ môn, công tắc `/admin`; nâng cấp SQLite v9 → v10; sinh thẻ `PHOTO_NOTES` đầu-cuối; một buổi gia sư trọn vẹn trong `TUTOR_FREE`), sửa ba chuỗi "ảnh chụp slide", và chủ dự án duyệt bảy giả định của spec.
- Đợt 9: làm các mục "Chưa kiểm chứng" ở trên (Docker build, migration trên Postgres thật, sơ đồ trên simulator, tab Dữ liệu và sơ đồ phiên trên trình duyệt, pha PREFS với Claude thật, `redocly lint`) và chủ dự án duyệt sáu giả định của spec Đợt 9.
- Đợt 10: làm các mục "Chưa kiểm chứng" ở trên (đăng nhập Codex bằng device code, một buổi gia sư trên Codex, thẻ lộ trình trên màn tuần, tab Gia sư AI trên trình duyệt, `redocly lint`).
- UAT ít nhất một iPhone cũ và một iPhone mới; kiểm tra dark mode, VoiceOver và màn hình nhỏ.
- Đo ingest 30 trang, matching top-1/top-3 và chất lượng Card theo rubric trong `trace.md`.

## Tài liệu nguồn

- [Đặc tả v2](studysnap-v2-solution-spec.md)
- [Kế hoạch triển khai iPhone-first](iphone-first-mvp-implementation-steps.md)
- [Migration guide](studysnap-v2-repo-migration-guide.md)
- [Ma trận truy vết](trace.md)
- [Tổng quan baseline v1](legacy-v1-notes.md)
