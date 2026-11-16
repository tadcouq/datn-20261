<img src="assets/icon.svg" width="64" height="64" alt="">

# StudySnap

Ứng dụng iPhone-first để chụp, tổ chức và ôn tập nội dung giảng đường. Monorepo pnpm:

- `server/`: NestJS + Prisma/PostgreSQL (Redis, MinIO, BullMQ, deck-worker).
- `client/`: Expo 57 / React Native 0.86 (development build, không dùng Expo Go).
- `contracts/openapi.yaml`: hợp đồng API; `deploy/` và `scripts/setup-server.sh`: triển khai.

## Chức năng hiện có

- **Môn học theo ba loại** (`FULL`, `PHOTO_NOTES`, `TUTOR_FREE`), tuần, tải PDF/PPTX (server ingest bằng
  LibreOffice + Poppler), slide.
- **Chụp luôn gắn môn học**: camera, Apple Vision OCR trên máy, xác nhận slide (hoặc `NONE`), thẻ AI nháp
  có trích dẫn, duyệt trong Draft inbox.
- **Provider AI tạo thẻ**: Anthropic, OpenAI, OpenAI-compatible, Gemini, DeepSeek (BYOK, key mã hoá),
  Apple Intelligence trên máy / PCC (PCC chờ entitlement của Apple).
- **Ôn thẻ** lịch 1/3/7/14 ngày, offline-first (SQLite + outbox); thư viện ảnh cũ (Photo v1) nằm ở Cài đặt.
- **Gia sư AI (self-host)**: CLI Claude hoặc Codex chạy trong container, host chọn runtime mặc định;
  luồng thăm dò, điều kiện học, lộ trình dạng sơ đồ node, giảng và kiểm tra. Quyền dùng hai tầng
  (host bật công tắc, mỗi thành viên tự bật).
- **Chia sẻ môn học** chỉ đọc cho thành viên cùng server (nhóm, mã mời, chia sẻ ảnh và báo cáo đã gỡ).
- **Trang `/admin`** (HTML tĩnh): tổng quan, tab "Gia sư AI" (đăng nhập CLI, runtime mặc định), phiên gia
  sư, trình quản lý DB "Dữ liệu" (không SQL tự do, có audit log). Trang `/status` cho vận hành.
- Auth JWT + refresh rotation, xoá tài khoản, rate limit `RATE_LIMITED`, bộ deploy production
  (Caddy HTTPS, backup/restore).

## Bắt đầu nhanh

Yêu cầu Node.js 22, pnpm 10.19.0 (Corepack), Docker.

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
pnpm install
docker compose up -d                                   # postgres, redis, minio
pnpm --filter @studysnap/server prisma:migrate
pnpm --filter @studysnap/server db:seed                # owner@ / member@studysnap.local, StudySnapDev123!
pnpm dev:server                                        # terminal 1
pnpm dev:client                                        # terminal 2 (cần development build: pnpm dev:client:ios)
pnpm typecheck && pnpm test                            # kiểm tra
```

Chạy cả stack bằng Docker (API + deck-worker) cho iPhone cùng LAN hoặc production:

```bash
docker compose --profile app up -d --build             # project studysnap-local
scripts/setup-server.sh local|production
```

## Tài liệu

- [AGENTS.md](AGENTS.md) (bản sao: [docs/agent-rules.md](docs/agent-rules.md)): quy tắc lập kế hoạch, kiểm tra và sửa lỗi cho agent/model tiếp tục dự án.
- [docs/status.md](docs/status.md): trạng thái triển khai, checklist nghiệm thu và lịch sử.
- [docs/architecture.md](docs/architecture.md): kiến trúc, đặc tả v2, truy vết yêu cầu, widget.
- [docs/development.md](docs/development.md): chạy Server, Client, Simulator và build iOS.
- [docs/deployment.md](docs/deployment.md): triển khai production, `/admin`, `/status`, gia sư Claude/Codex.
