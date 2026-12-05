<img src="assets/icon.svg" width="64" height="64" alt="">

# StudySnap

Ứng dụng iPhone-first để chụp, tổ chức và ôn tập nội dung giảng đường, chạy trên máy chủ tự host. Monorepo pnpm:

- `server/`: NestJS + Prisma/PostgreSQL (Redis, MinIO, BullMQ, deck-worker).
- `client/`: Expo 57 / React Native 0.86 (development build, không dùng Expo Go).
- `contracts/openapi.yaml`: hợp đồng API; `deploy/` và `scripts/setup-server.sh`: triển khai.

## Chức năng hiện có

- **Thiết lập lần đầu** 5 bước (máy chủ LAN/Tailscale/HTTPS có kiểm tra kết nối, đăng nhập, cách AI soạn thẻ,
  môn đầu tiên) và tab **Hôm nay** (việc tiếp theo, danh sách bắt đầu, lịch tháng).
- **Môn học theo ba loại** (`FULL`, `PHOTO_NOTES`, `TUTOR_FREE`), theo tuần hoặc theo chương, ngày thi; tải
  PDF/PPTX (server ingest bằng LibreOffice + Poppler, trang scan OCR bằng Tesseract), trình xem slide.
- **Chụp luôn gắn môn học**: Apple Vision OCR trên máy (hoặc Claude trên máy chủ), khớp slide không phân biệt
  dấu, người học xác nhận slide (hoặc `NONE`), thẻ AI nháp có trích dẫn.
- **Thẻ ôn** từ ảnh chụp, từ slide, từ gia sư hoặc tự viết; duyệt/bỏ trong tab Thẻ ôn. **Ôn tập** 1/3/7/14 ngày
  theo độ tự tin, offline-first (SQLite + outbox), ôn theo môn, ôn trước hạn để luyện thi.
- **Màn AI** gộp: soạn thẻ (Apple Intelligence trên máy, AI của máy chủ, khoá API riêng: Anthropic, OpenAI,
  OpenAI-compatible, Gemini, DeepSeek; khoá mã hoá), đọc chữ trong ảnh, gia sư.
- **Gia sư AI (self-host)**: CLI Claude hoặc Codex trên máy chủ; thăm dò, điều kiện học, lộ trình dạng sơ đồ
  node, giảng và kiểm tra, tự đánh giá và nhớ điểm yếu theo môn, viết thẻ nháp cho chỗ hổng. Quyền hai tầng.
- **Hiệu suất học**: độ thuộc, tỉ lệ nhớ 8 tuần, thẻ hay quên, sẵn sàng thi, tóm tắt gia sư theo môn.
- **Chia sẻ môn học** chỉ đọc cho thành viên cùng máy chủ.
- **Trang `/admin`** (HTML tĩnh): Tổng quan (quyền thành viên, chi phí gia sư), Người dùng, Gia sư AI, Phiên
  gia sư, Nhật ký, Dữ liệu. Trang `/status` cho vận hành.
- Auth JWT + refresh rotation, xoá tài khoản, rate limit, ảnh qua `GET /v1/media` (liên kết ký), bộ deploy
  production (Caddy HTTPS, backup/restore), HTTPS qua Tailscale (`scripts/tailscale-https.sh`).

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
- [docs/product-brief.md](docs/product-brief.md): hồ sơ sản phẩm (chức năng, use case, điểm mạnh, điểm yếu) cho báo cáo.
- [docs/status.md](docs/status.md): trạng thái triển khai, kiểm chứng, giả định chờ duyệt, lịch sử theo đợt, lỗi đã biết.
- [docs/architecture.md](docs/architecture.md): kiến trúc, quyết định sản phẩm, truy vết yêu cầu, widget.
- [docs/development.md](docs/development.md): chạy Server, Client, Simulator và build iOS.
- [docs/deployment.md](docs/deployment.md): triển khai production, `/admin`, `/status`, gia sư Claude/Codex.
