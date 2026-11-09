<img src="assets/icon.svg" width="64" height="64" alt="">

# StudySnap

Ứng dụng chụp, tổ chức và ôn tập nội dung giảng đường. Repository hiện chứa
implementation v1 theo hướng photo-first/local-first và đặc tả đích v2 theo hướng
Course/Week, OCR, khớp slide, thẻ AI có nguồn dẫn và Course Pack.

> **Lưu ý trạng thái:** tài liệu v2 là kiến trúc đích, chưa phải danh sách chức năng
> đã triển khai. Xem migration guide và traceability trước khi đánh giá readiness.

- [Đặc tả giải pháp StudySnap v2](docs/studysnap-v2-solution-spec.md)
- [Các bước triển khai MVP iPhone-first](docs/iphone-first-mvp-implementation-steps.md)
- [Hướng dẫn chuyển đổi repository sang v2](docs/studysnap-v2-repo-migration-guide.md)
- [Ma trận truy vết yêu cầu](docs/trace.md)
- [Đánh giá readiness hiện tại](docs/mvp-readiness.md)
- [Ghi chú lịch sử baseline v1](docs/legacy-v1-notes.md)
- [Widget iPhone và hướng dẫn kiểm thử](docs/widget-iphone.md)
- [Hướng dẫn Developer: chạy Server, Client và iPhone Simulator](docs/developer-local-setup.md)
- [OpenAPI contract v0.2.0](contracts/openapi.yaml)
- [Biến môi trường client](client/.env.example)
- [Biến môi trường server](server/.env.example)

Khởi động hạ tầng local:

```bash
docker compose up -d
docker compose ps
```

## Trạng thái implementation v1

Các chức năng dưới đây là baseline đã có code, không phải coverage của v2 (chi tiết tại
[ghi chú baseline v1](docs/legacy-v1-notes.md) và [traceability v2](docs/trace.md)):

- Expo mobile: camera, preview, lưu ảnh app-private, SQLite library.
- Phiên ôn local với confidence, thời gian nhớ lại tối thiểu 3 giây và lịch
  1/3/7/14 ngày.
- Thư viện theo ngày/môn, tìm kiếm, xem chi tiết, sửa ghi chú và xóa ảnh cùng
  lịch ôn liên quan.
- Progress 8 tuần, số thẻ đến hạn, tỉ lệ nhớ, độ hiệu chỉnh và chuỗi ngày mềm.
- Nhắc ôn cục bộ theo giờ chọn, xuất metadata JSON và xóa dữ liệu cá nhân trên
  thiết bị.
- NestJS: env validation, CORS allowlist, trace ID, response envelope và health.
- PostgreSQL schema + migration cho account, group, session, share và report.
- JWT access token + opaque refresh token rotation/reuse detection.
- Tạo nhóm, mã mời, tham gia nhóm và membership authorization.
- Upload queue bền vững trên SQLite; client nén/strip metadata trước khi gửi.
- Server xác minh lại ảnh, tạo thumbnail, lưu MinIO private và phát signed URL.
- Bảng tin nhóm trên mobile với pull-to-refresh, thumbnail và viewer dùng signed
  URL ngắn hạn; ảnh nhóm không được lưu vào thư viện cá nhân.
- Thành viên có thể báo cáo nội dung; người đăng hoặc owner có thể soft-delete
  ảnh, với RBAC phía server và audit log cho thao tác gỡ.
- Hoàn chỉnh vòng đời Social: thu hồi mã mời, xem/xóa thành viên, rời/giải tán
  nhóm và xóa tài khoản server có xác nhận mật khẩu.
- Một ảnh có thể chia sẻ độc lập vào nhiều nhóm; client lưu mapping share và
  dùng hàng đợi bền vững để gỡ bản server khi ảnh local bị xóa.
- System Admin có hàng đợi report, xem media có audit và quyết định
  `REMOVE`/`DISMISS`; email admin được allowlist qua `ADMIN_EMAILS`.
- Trang quản trị web `/admin` (không cần build): tình trạng server, đăng nhập
  Claude Code cho container ngay trên trình duyệt, xử lý báo cáo, xem phiên gia sư.
- Gia sư AI (chỉ admin, self-host): Claude Code CLI trong container hỏi thăm dò,
  lập kế hoạch, giảng theo slide của tuần và kiểm tra lại; app mở từ màn tuần học.
- API có rate limit toàn cục cấu hình được và trả mã ổn định `RATE_LIMITED`.
- Bộ deploy production gồm server image, PostgreSQL/Redis/MinIO, Caddy HTTPS và
  script backup/restore có bước xác nhận an toàn.

Đánh giá mức sẵn sàng và checklist pilot nằm tại
[docs/mvp-readiness.md](docs/mvp-readiness.md).

Thiết lập lần đầu trên máy có Node.js 22 và pnpm:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
pnpm install
docker compose up -d
pnpm --filter @studysnap/server prisma:migrate
pnpm --filter @studysnap/server db:seed
pnpm dev:server
```

Tài khoản seed dành riêng cho local development:

```text
owner@studysnap.local  / StudySnapDev123!
member@studysnap.local / StudySnapDev123!
```

Terminal khác chạy mobile development build:

```bash
pnpm dev:client
```

Chạy cả stack bằng Docker (API, deck-worker có sẵn LibreOffice + Poppler) cho
iPhone cùng mạng LAN, hoặc production trên Linux có domain thật:

```bash
scripts/setup-server.sh local        # http://<IP-LAN>:3000/v1 + /status
scripts/setup-server.sh production   # sinh secret, Caddy TLS, https://<API_DOMAIN>/v1
```

Chi tiết, trang trạng thái `/status`, trang quản trị `/admin` và cách bật gia sư
Claude Agent: [docs/deployment.md](docs/deployment.md).

Triển khai production thủ công sau khi DNS của `API_DOMAIN` và `MEDIA_DOMAIN` cùng trỏ về
máy chủ:

```bash
cp deploy/.env.production.example deploy/.env.production
# Điền secret thật và allowlist ADMIN_EMAILS, sau đó:
docker compose --env-file deploy/.env.production \
  -f deploy/docker-compose.production.yml up -d --build
curl -fsS "https://$(sed -n 's/^API_DOMAIN=//p' deploy/.env.production)/v1/health/ready"
```

Chi tiết backup, restore và checklist sau deploy nằm trong
[hướng dẫn developer](docs/developer-local-setup.md) và các script trong `deploy/`.
