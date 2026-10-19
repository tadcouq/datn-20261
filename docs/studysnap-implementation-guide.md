# StudySnap — kiến trúc triển khai và runbook phát triển

Phiên bản: 0.1 · Căn cứ SRS ngày 15/10/2026

## 0. Quyết định kiến trúc và phạm vi

StudySnap là ứng dụng **mobile local-first**, không phải một client mỏng phụ thuộc
server. Ranh giới dữ liệu bắt buộc như sau:

| Thành phần | Nguồn sự thật | Không được làm |
| --- | --- | --- |
| Ảnh gốc, môn học, ghi chú cá nhân, lịch ôn, kết quả ôn, heatmap | SQLite + vùng file riêng trên thiết bị | Server không nhận ảnh gốc và không tính lịch ôn cá nhân |
| Tài khoản, nhóm, thành viên, mã mời, báo cáo | PostgreSQL | Client không tự suy diễn quyền quản trị |
| Bản ảnh chủ động chia sẻ, thumbnail | S3/MinIO; metadata ở PostgreSQL | Không upload tự động; không giữ EXIF; không dùng bucket public |
| Hàng đợi upload và retry | SQLite trên client | Không mất hàng đợi khi app bị đóng |
| Idempotency/rate limit/cache ngắn hạn | Redis | Không dùng Redis làm nguồn dữ liệu bền vững |

Stack tham chiếu để các mẫu cấu hình thống nhất:

- Client: Expo development build, React Native, TypeScript, Expo Router,
  TanStack Query, Zustand, React Hook Form + Zod, Expo SQLite.
- Server: Node.js LTS, NestJS, TypeScript, Prisma, PostgreSQL, Redis, S3/MinIO,
  BullMQ cho xử lý thumbnail nền.
- Monorepo: pnpm workspaces; contract-first bằng OpenAPI 3.1.
- ID: UUID v7 sinh ở client cho dữ liệu local; timestamp truyền dạng ISO 8601 UTC,
  đồng thời lưu `deviceTimezone` theo IANA khi logic ngày cần múi giờ.

Giai đoạn 1 (M1–M4, M9 cơ bản) phải chạy được khi hoàn toàn không có server.
Feature flag `EXPO_PUBLIC_ENABLE_SOCIAL=false` giữ M5–M6 ngoài MVP. AI và widget
không nằm trên critical path của server.

## PHẦN 1 — Ma trận phân chia và điều phối agent

### 1.1 Mô hình điều phối

Master Agent giữ backlog và integration gates; các agent chuyên trách chỉ sửa
phạm vi đã giao. Mỗi task phải có một **Task Packet**:

```yaml
task_id: SS-API-012
owner_agent: backend-api
feature_refs: [F-10, F-11]
goal: "Tạo endpoint chia sẻ ảnh nén có idempotency"
inputs:
  openapi: contracts/openapi.yaml
  adr: docs/adr/ADR-004-media-upload.md
allowed_paths:
  - server/src/modules/shares/**
  - server/test/shares/**
dependencies: [SS-DB-006, SS-AUTH-004]
acceptance:
  - "Cùng Idempotency-Key và cùng payload trả cùng share id"
  - "Người ngoài nhóm nhận 403"
  - "Ảnh có EXIF bị từ chối hoặc được strip lại ở server"
evidence:
  - unit_test
  - integration_test
  - openapi_diff
```

Luồng chuẩn:

```mermaid
flowchart LR
    BA[SRS / Feature ID] --> O[Master Agent]
    O --> C[Contract & ADR]
    C --> DB[Database Agent]
    C --> API[Backend API Agent]
    C --> UI[Client UI Agent]
    DB --> SEC[Security review]
    API --> SEC
    UI --> INT[Integration gate]
    SEC --> INT
    INT --> QA[QA Agent]
    QA --> DEVOPS[DevOps release gate]
```

Không giao cùng một file cho hai agent trong cùng lượt. Thay đổi contract đi
trước implementation; thay đổi schema đi qua migration mới, không sửa migration
đã chạy. Master Agent từ chối merge nếu generated client types khác OpenAPI.

### 1.2 Ma trận agent

| Agent | Phạm vi sở hữu | Đầu vào | Đầu ra bắt buộc | Gate/không được vượt ranh giới |
| --- | --- | --- | --- | --- |
| **Master / Orchestrator** | Chia Epic theo F-ID; dependency graph; giao Task Packet; xử lý xung đột; chốt contract | SRS, ADR, backlog, CI | Kế hoạch, owner rõ ràng, integration report, quyết định go/no-go | Không tự đổi yêu cầu nghiệp vụ; không merge khi contract/test lệch |
| **Database & Data Modeling** | PostgreSQL schema, Prisma models, migration, seed, indexes, retention | ERD, query pattern, F-08–F-12 | Migration forward-only, seed idempotent, query/index notes | Không đưa ảnh gốc/lịch ôn cá nhân lên server; xoá cascade phải được test |
| **Backend Core & API** | Module, controller, service, repository, worker thumbnail, OpenAPI implementation | Contract đã duyệt, schema DB | API, domain errors, structured logs, integration tests | Không trả object ORM trực tiếp; không thay contract đơn phương |
| **Auth & Security** | Login, RBAC, JWT rotation, password hash, signed URL, rate limit, audit | Threat model, role matrix | Guards/policies, token flow, abuse tests, security checklist | Refresh token phải hash khi lưu; log không chứa token/PII/media URL |
| **UI / Component** | Screen, design tokens, accessible components, camera/library/review UI | Wireframe, states, generated types | Story/screen states, component tests, accessibility labels | Không gọi HTTP trực tiếp trong component; không dùng màu làm tín hiệu duy nhất |
| **State & API Integration** | SQLite repositories, Zustand, Query cache, API client, offline upload queue | OpenAPI client, local schema | Adapter, retry policy, conflict rules, loading/error states | Server state không chép vào global store tùy tiện; URL ký không persist |
| **Routing & Form/Validation** | Expo Router, auth guards, deep link/widget route, RHF/Zod schema | IA, API schema | Route map, guards, form validation, navigation tests | Guard social route nhưng không chặn M1–M4 khi chưa đăng nhập |
| **DevOps** | Compose, secrets, CI/CD, backup/restore, observability | Runtime matrix, SLO/NFR | Reproducible env, healthcheck, deploy/rollback runbook | Không commit secret; backup chỉ đạt khi restore test thành công |
| **Testing / QA** | Test pyramid, fixtures, traceability F-ID → test, E2E | Acceptance criteria, risk register | Test cases, automated suites, defect evidence | Không đóng feature nếu thiếu negative/offline/security cases |

### 1.3 Phân rã backlog và dependency

| Workstream | Task chính | Agent dẫn dắt | Phụ thuộc |
| --- | --- | --- | --- |
| Local foundation | File atomic write, SQLite schema, permissions | State/API Integration | Không |
| Capture/library | F-01–F-03 | UI + Routing/Form | Local foundation |
| Review/progress | F-04–F-07 | State/API Integration | Capture/library |
| Identity/group | F-08–F-09 | Auth/Security + Backend API | DB + contract |
| Share/feed | F-10–F-12 | Backend API + State/API Integration | Identity/group + object storage |
| Widget/AI | F-13–F-14 | UI/Platform agents | MVP đã ổn định |
| Delivery | CI, backup, monitoring, release | DevOps + QA | Tất cả gate tương ứng |

Thứ tự song song an toàn sau khi contract được đóng băng:

1. Database Agent viết migration và seed; Auth Agent viết policy/guard.
2. Backend Agent implement theo mock repository; Client Integration Agent sinh
   types/API mock từ OpenAPI; UI Agent dùng mock states.
3. Khi migration sẵn sàng, Backend chuyển sang repository thật.
4. QA chạy contract test, integration test và E2E; Orchestrator đối chiếu F-ID.

### 1.4 Definition of Ready / Done

Một task chỉ **Ready** khi có F-ID, phạm vi client/server, payload hoặc local
schema, error states, acceptance criteria và owner. Task chỉ **Done** khi:

- lint/typecheck/test qua; migration chạy được trên DB rỗng;
- OpenAPI validate và generated types không có diff;
- có test happy path, permission denied, validation, offline/retry nếu liên quan;
- không ghi secret, token, email, presigned URL hoặc nội dung ảnh vào log;
- tài liệu env/runbook cập nhật trong cùng change set.

## PHẦN 2 — Hợp đồng kỹ thuật Client–Server

### 2.1 Ranh giới Client và Server

**Client chịu trách nhiệm:** chụp/lưu ảnh gốc nguyên tỷ lệ; local database; lịch
spaced repetition 1/3/7/14 ngày; local notification; heatmap; nén cạnh dài tối
đa 1600 px; xoá EXIF; durable upload queue; UI optimistic phù hợp.

**Server chịu trách nhiệm:** identity; membership/RBAC; idempotency; lưu bản nén;
tạo thumbnail; feed authorization; signed URL; report/takedown; backup/audit. Dù
client đã strip EXIF, server vẫn phải kiểm tra hoặc strip lần hai theo defense in
depth.

Server không trả đường dẫn storage nội bộ. Feed chỉ trả signed thumbnail URL;
endpoint chi tiết kiểm tra membership rồi mới phát signed compressed-image URL.

### 2.2 Quy chuẩn REST và dữ liệu

- Base URL: `/v1`; resource dùng danh từ số nhiều, kebab-case nếu nhiều từ.
- JSON field dùng `camelCase`; database dùng `snake_case`; mapping ở repository.
- `GET` đọc, `POST` tạo/action không idempotent, `PATCH` cập nhật một phần,
  `DELETE` xoá. Không dùng verb trong URL, trừ action domain rõ như
  `/auth/refresh` hoặc `/reports/{id}/resolve`.
- Cursor pagination: `?cursor=<opaque>&limit=20`; không cho client giải mã cursor.
- Mọi thời điểm là ISO 8601 UTC (`2026-10-15T10:30:00.000Z`). Ngày heatmap là
  local date `YYYY-MM-DD` và đi cùng IANA timezone khi đồng bộ metadata.
- `Content-Type: application/json`; upload dùng `multipart/form-data`.
- `Idempotency-Key: <UUID>` bắt buộc khi upload/chia sẻ. Server lưu fingerprint
  request và response tối thiểu 24 giờ; key cũ + payload khác trả `409`.
- `X-Request-Id` từ client là tùy chọn; server luôn trả `traceId` và tự sinh nếu
  đầu vào thiếu/không hợp lệ.

Status code chuẩn:

| Code | Dùng cho |
| --- | --- |
| 200 | Đọc/cập nhật/action thành công |
| 201 | Tạo resource thành công |
| 204 | Xoá thành công, không có body |
| 400 | Request malformed hoặc media không đạt policy |
| 401 | Thiếu/sai/hết hạn access token |
| 403 | Đã xác thực nhưng không có quyền/không thuộc nhóm |
| 404 | Resource không tồn tại hoặc cần che giấu sự tồn tại |
| 409 | Conflict/idempotency key dùng sai |
| 413 | Upload quá lớn |
| 422 | Schema/field validation thất bại |
| 429 | Rate limit |
| 500 | Lỗi nội bộ; message công khai không lộ chi tiết |

Success wrapper:

```json
{
  "data": {
    "id": "0199d0f0-b15d-7b9a-8b0c-143e57d25730",
    "status": "ready"
  },
  "meta": { "nextCursor": null },
  "traceId": "01K7B6EZZEP2VQKZK8JQ1CB6HJ"
}
```

Error wrapper:

```json
{
  "error": {
    "code": "GROUP_NOT_MEMBER",
    "message": "Bạn không có quyền truy cập nhóm này.",
    "details": [{ "field": "groupId", "reason": "membership_required" }]
  },
  "traceId": "01K7B6EZZEP2VQKZK8JQ1CB6HJ"
}
```

`error.code` ổn định để client phân nhánh; `message` có thể bản địa hoá và không
được dùng làm logic. Namespace tối thiểu: `AUTH_*`, `GROUP_*`, `MEDIA_*`,
`VALIDATION_*`, `RATE_LIMITED`, `INTERNAL_ERROR`.

### 2.3 Xác thực, phiên và RBAC

1. `POST /v1/auth/login` trả access token 15 phút và refresh token 30 ngày.
2. Client lưu token trong iOS Keychain/Android Keystore (Expo SecureStore), tuyệt
   đối không lưu AsyncStorage/SQLite/log.
3. Request gửi `Authorization: Bearer <access-token>`.
4. Khi nhận `401 AUTH_ACCESS_EXPIRED`, interceptor dùng một single-flight promise
   gọi `POST /v1/auth/refresh`; các request khác chờ, không refresh song song.
5. Server rotate refresh token mỗi lần dùng; DB chỉ lưu hash token, family ID,
   expiry và revoked time. Phát hiện reuse thì revoke cả family.
6. Refresh thất bại: xoá token an toàn, đưa về màn hình login; dữ liệu M1–M4 và
   upload queue cục bộ vẫn giữ nguyên.
7. Logout revoke refresh session. Xoá tài khoản là workflow riêng, có xác nhận và
   background deletion/audit phù hợp.

RBAC không chỉ dựa trên role toàn cục. Mọi tài nguyên nhóm phải kiểm tra
membership hiện tại: `OWNER`, `MEMBER`; System Admin chỉ truy cập media khi xử lý
report và phải tạo audit event.

Refresh request mẫu:

```http
POST /v1/auth/refresh HTTP/1.1
Content-Type: application/json

{"refreshToken":"<opaque-or-jwt-refresh-token>"}
```

```json
{
  "data": {
    "accessToken": "<jwt>",
    "refreshToken": "<rotated-token>",
    "expiresIn": 900,
    "tokenType": "Bearer"
  },
  "traceId": "01K7B6EZZEP2VQKZK8JQ1CB6HJ"
}
```

### 2.4 Hai API contract mẫu

Contract máy đọc nằm tại [`contracts/openapi.yaml`](../contracts/openapi.yaml),
gồm:

- `POST /v1/auth/login`: JSON, validation email/password, token pair.
- `POST /v1/groups/{groupId}/shares`: Bearer JWT + `Idempotency-Key`, multipart
  image đã nén/strip EXIF, xử lý các lỗi 403/409/413/422.

Ví dụ upload:

```bash
curl -X POST 'http://localhost:3000/v1/groups/0199d0db-32ee-7f99-a6d7-9d2d24e6a577/shares' \
  -H 'Authorization: Bearer <access-token>' \
  -H 'Idempotency-Key: 0199d0f0-b15d-7b9a-8b0c-143e57d25730' \
  -F 'clientMediaId=0199d0f0-b15d-7b9a-8b0c-143e57d25730' \
  -F 'capturedAt=2026-10-15T10:30:00.000Z' \
  -F 'width=1200' \
  -F 'height=1600' \
  -F 'image=@./fixtures/lecture-compressed.jpg;type=image/jpeg'
```

## PHẦN 3 — Cấu hình và triển khai cho developer

Runbook thao tác từng lệnh cho Server, Client, Android Emulator và iPhone
Simulator được tách riêng tại
[`docs/developer-local-setup.md`](developer-local-setup.md). Phần dưới đây tập
trung vào quyết định kiến trúc và chuẩn cấu hình dùng chung.

### 3.1 Monorepo đề xuất

```text
studysnap/
├── client/                         # Expo React Native application
│   ├── app/                        # Expo Router routes
│   │   ├── (public)/login.tsx
│   │   ├── (tabs)/capture.tsx
│   │   ├── (tabs)/library.tsx
│   │   ├── (tabs)/review.tsx
│   │   └── groups/[groupId].tsx
│   ├── src/
│   │   ├── components/             # Pure reusable UI
│   │   ├── features/               # capture, library, review, groups, share
│   │   ├── db/                     # SQLite schema/migrations/repositories
│   │   ├── api/                    # generated client + interceptor
│   │   ├── queue/                  # durable upload jobs
│   │   ├── stores/                 # local UI/session state
│   │   └── validation/             # Zod form schemas
│   ├── assets/
│   ├── app.config.ts
│   └── .env.example
├── server/                         # NestJS application
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts
│   ├── src/
│   │   ├── modules/                # auth, users, groups, shares, reports
│   │   ├── common/                 # guards, filters, pipes, interceptors
│   │   ├── config/                 # validated env and CORS
│   │   ├── storage/                # S3 adapter
│   │   └── workers/                # thumbnail/deletion jobs
│   ├── test/                       # integration/e2e
│   └── .env.example
├── packages/
│   ├── api-client/                 # generated từ OpenAPI; không sửa tay
│   ├── contracts/                  # shared API schemas/errors
│   └── config/                     # tsconfig/eslint presets
├── contracts/openapi.yaml
├── docs/adr/
├── docker-compose.yml
├── pnpm-workspace.yaml
└── package.json
```

Không chia sẻ domain model/ORM type trực tiếp giữa client và server. Chỉ chia sẻ
contract sinh từ OpenAPI; local model được map rõ sang transport DTO.

### 3.2 Biến môi trường

File dùng ngay:

- Client: [`client/.env.example`](../client/.env.example)
- Server: [`server/.env.example`](../server/.env.example)

Thiết lập:

```bash
cp client/.env.example client/.env
cp server/.env.example server/.env
openssl rand -base64 48
openssl rand -base64 48
```

Dán hai giá trị khác nhau vào `JWT_ACCESS_SECRET` và `JWT_REFRESH_SECRET`.
Không commit `.env`. Biến `EXPO_PUBLIC_*` là công khai trong app bundle, vì vậy
không bao giờ đặt secret/API key vào đó. `VITE_*` chỉ là alias cho web client
tương lai; Expo mobile dùng `EXPO_PUBLIC_API_BASE_URL`.

### 3.3 Docker local

[`docker-compose.yml`](../docker-compose.yml) chạy PostgreSQL, Redis và MinIO.

```bash
docker compose up -d
docker compose ps
docker compose logs minio-init
```

Các endpoint local:

| Dịch vụ | Địa chỉ |
| --- | --- |
| PostgreSQL | `localhost:5432` |
| Redis | `localhost:6379` |
| MinIO S3 | `http://localhost:19000` |
| MinIO Console | `http://localhost:19001` |

`S3_ENDPOINT` là địa chỉ Server dùng để kết nối kho ảnh. `S3_PUBLIC_ENDPOINT` là
địa chỉ được ký vào URL trả cho mobile client; hai giá trị có thể khác nhau khi
Server chạy trong Docker hoặc sau reverse proxy. Không dùng hostname nội bộ như
`minio` hoặc `host.docker.internal` làm public endpoint.

Volume được giữ khi `docker compose down`. Chỉ dùng `down -v` khi chủ động muốn
xoá toàn bộ dữ liệu local.

### 3.4 CORS NestJS

Native iOS/Android request không chịu browser CORS; Expo web, Swagger và admin
web có. Không dùng `origin: '*'` cùng credentials. Cấu hình fail-fast:

```ts
// server/src/main.ts
const origins = (process.env.CORS_ORIGINS ?? '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

app.enableCors({
  origin(origin, callback) {
    if (!origin || origins.includes(origin)) return callback(null, true);
    return callback(new Error(`CORS origin not allowed: ${origin}`), false);
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id'],
  credentials: false, // token gửi bằng Authorization header, không dùng cookie
  maxAge: 600,
});
```

Không thêm `no-cors` ở client: nó che lỗi và làm response không đọc được. Thêm
đúng origin vào `CORS_ORIGINS`, restart server và kiểm tra preflight.

### 3.5 API client và refresh single-flight

```ts
// client/src/api/http.ts (rút gọn)
import axios from 'axios';

export const http = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_BASE_URL,
  timeout: 15_000,
});

let refreshing: Promise<string> | null = null;

http.interceptors.response.use(undefined, async (error) => {
  const request = error.config;
  const expired = error.response?.status === 401 &&
    error.response?.data?.error?.code === 'AUTH_ACCESS_EXPIRED';

  if (!expired || request._retried) throw error;
  request._retried = true;
  refreshing ??= rotateTokenFromSecureStore().finally(() => { refreshing = null; });
  const accessToken = await refreshing;
  request.headers.Authorization = `Bearer ${accessToken}`;
  return http(request);
});
```

Request refresh phải dùng một Axios instance riêng không gắn interceptor trên,
nếu không sẽ tạo vòng lặp vô hạn. Upload queue retry lỗi network/5xx/429 với
exponential backoff + jitter; không retry 400/401/403/413/422 tự động.

## PHẦN 4 — Quy trình thực thi cho developer

### Bước 1 — Khởi tạo và cấu hình môi trường

Yêu cầu: Node.js LTS, pnpm qua Corepack, Docker Engine/ Desktop, Android Studio
hoặc Xcode; dùng Expo development build vì camera/widget/native storage không nên
phụ thuộc Expo Go.

```bash
corepack enable
docker compose up -d
cp server/.env.example server/.env
cp client/.env.example client/.env
pnpm install
docker compose ps
```

Trên Android emulator đổi API host thành `http://10.0.2.2:3000/v1`. Trên thiết
bị thật, máy dev và điện thoại phải cùng mạng và dùng LAN IP của máy dev; mở
firewall port 3000 nếu cần.

### Bước 2 — Server-first setup

```bash
pnpm --filter server prisma generate
pnpm --filter server prisma migrate dev
pnpm --filter server db:seed
pnpm --filter server dev
curl -i http://localhost:3000/v1/health
```

Seed tối thiểu phải idempotent: một user owner, một member, một group, membership
và một share metadata. Không seed ảnh thật/PII. `/health/live` chỉ kiểm tra process;
`/health/ready` kiểm tra PostgreSQL, Redis và object storage với timeout ngắn.

Validate contract và sinh client (script cụ thể có thể dùng Redocly + Orval):

```bash
pnpm exec redocly lint contracts/openapi.yaml
pnpm --filter api-client generate
git diff --exit-code packages/api-client
```

Nếu backend chưa xong, chạy mock server sinh từ chính OpenAPI; không viết payload
mock lệch contract:

```bash
pnpm exec prism mock contracts/openapi.yaml --port 4010
```

### Bước 3 — Client integration

1. Chạy SQLite migrations trước khi mount routes.
2. Kiểm tra quyền camera/notification và hiển thị đường dẫn tới OS Settings khi
   bị từ chối vĩnh viễn.
3. Dùng generated API client trong service/adapters; component không import Axios.
4. SecureStore giữ token; SQLite giữ upload job gồm `idempotencyKey`, local URI,
   checksum, attempt count và next attempt time.
5. Dùng mock base URL `http://<host>:4010` cho UI cho tới khi server endpoint qua
   contract test.

```bash
pnpm --filter client start
pnpm --filter client android
# macOS/iOS:
pnpm --filter client ios
```

### Bước 4 — Ghép nối và kiểm thử cục bộ

Smoke sequence bắt buộc:

1. Mở app offline → chụp → lưu file atomic → bản ghi xuất hiện dưới 2 giây.
2. Tạo lịch +1 ngày; giả lập due → confidence → flip → Remember/Blurred/Forgot;
   xác nhận interval và heatmap đổi đúng.
3. Bật social, login, vào group; nén/strip EXIF và enqueue share.
4. Tắt mạng giữa upload, mở lại app, bật mạng; job tiếp tục với cùng
   `Idempotency-Key` và server chỉ có một share.
5. User ngoài nhóm gọi feed/media → 403/404; member chỉ tải thumbnail khi mở feed.
6. Access token hết hạn → đúng một refresh request; refresh lỗi không làm mất ảnh
   hoặc lịch local.
7. Xoá share → metadata, object và thumbnail bị xoá qua job; feed không còn item.

Lệnh gate đề xuất:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter server test:integration
pnpm --filter client test
pnpm e2e
```

### Bước 5 — Xử lý ngoại lệ thường gặp

| Triệu chứng | Chẩn đoán nhanh | Cách xử lý đúng |
| --- | --- | --- |
| Browser báo CORS/preflight | Origin/headers không trong allowlist | Thêm origin chính xác vào `CORS_ORIGINS`; cho phép `Idempotency-Key`; restart server; không dùng `no-cors` |
| Android emulator `Network Error` | `localhost` trỏ vào emulator | Dùng `10.0.2.2`; thiết bị thật dùng LAN IP |
| 422 sai kiểu/ngày | Handwritten DTO lệch OpenAPI hoặc gửi local date sai | Regenerate client; validate Zod; gửi timestamp UTC và timezone riêng |
| Refresh gọi liên tục | Interceptor bắt cả request refresh hoặc nhiều refresh đồng thời | Instance riêng + single-flight + cờ `_retried`; revoke/clear khi refresh fail |
| Upload tạo bản trùng | Sinh key mới khi retry | Persist một idempotency key theo job; chỉ tạo key cho action mới |
| Upload 413 | Ảnh chưa nén hoặc multipart limit thấp | Resize cạnh dài ≤1600, kiểm tra ≤10 MiB; đồng bộ limit proxy/NestJS |
| MinIO `AccessDenied` | Bucket/credential sai hoặc public policy bị kỳ vọng | Kiểm tra `minio-init`, env và presigned URL; bucket phải private |
| Migration fail | DB chưa healthy hoặc schema drift | `docker compose ps`; chạy migration trên DB sạch trong CI; không sửa migration cũ |
| Heatmap lệch một ngày | Trộn UTC date với ngày thiết bị | Lưu instant UTC; derive ngày bằng IANA timezone tại thời điểm hiển thị |
| Ảnh/file record lệch nhau | App chết giữa hai thao tác | Ghi file tạm → fsync/rename → transaction DB; startup reconciliation dọn orphan |
| Signed URL hết hạn | Client persist/cache URL | Xin URL mới khi 403/expiry; chỉ cache object theo media ID/checksum |

## 5. Kiểm thử và vận hành tối thiểu

Test pyramid:

- Unit: spaced-repetition policy, heatmap state, validation, permission policy,
  image metadata sanitizer.
- Integration: PostgreSQL repository, Redis idempotency, S3 adapter, token rotation,
  cascade/takedown.
- Contract: OpenAPI lint + server response validation + generated client compile.
- E2E mobile: camera permission, offline capture/restart, review session, queued
  upload/reconnect, session expiry.
- Security: outsider access, invite expiry/full group, MIME spoofing, oversized
  file, malicious filename, refresh reuse, rate limit.

Backup PostgreSQL và object storage ra nơi khác hằng ngày; mã hoá backup. Mỗi
tháng thực hiện restore test vào môi trường tách biệt và ghi nhận RPO/RTO. Metrics
tối thiểu: API latency/error rate, queue depth/failure, storage growth, DB backup
age; tuyệt đối không gắn email, note hoặc media URL vào metric label.

## 6. Các quyết định cần Product Owner chốt

Các giá trị hiện dùng là cấu hình, chưa được hard-code: nhóm tối đa 20 người,
invite 72 giờ, ảnh cạnh dài 1600 px, upload 10 MiB, 10 thẻ/ngày, note hợp lệ từ
10 ký tự. Trước pilot cần chốt thêm:

1. Heatmap tính ngày chụp hay ngày hoạt động ôn; tài liệu này giữ giả định SRS là
   ngày chụp và tích vàng hồi tố.
2. Login email/password hay OAuth; nếu có provider bên thứ ba trên iOS phải đánh
   giá yêu cầu Sign in with Apple.
3. Thời hạn lưu media, quota/user và quyền tải ảnh của thành viên.
4. Ảnh gốc ở app-private storage hay thư viện hệ thống; kiến trúc này chọn
   app-private storage để tránh mất liên kết ngoài ý muốn.
5. Phạm vi backup nén so với sync đa thiết bị; hiện chỉ cam kết bản nén.

Các quyết định này phải được ghi thành ADR hoặc product decision trước khi agent
thực thi feature liên quan.

## 7. Triển khai production

### 7.1 Chuẩn bị DNS và secret

Máy chủ cần Docker Compose v2, public TCP `80/443` và UDP `443`. Tạo hai bản ghi
DNS cùng trỏ về máy chủ: `API_DOMAIN` cho NestJS và `MEDIA_DOMAIN` cho signed URL
MinIO. Không dùng IP hoặc hostname nội bộ làm `MEDIA_DOMAIN` vì host là một phần
của chữ ký S3.

```bash
cp deploy/.env.production.example deploy/.env.production
openssl rand -base64 48  # JWT_ACCESS_SECRET
openssl rand -base64 48  # JWT_REFRESH_SECRET, phải khác access secret
openssl rand -base64 32  # POSTGRES_PASSWORD
openssl rand -base64 32  # MINIO_ROOT_PASSWORD
chmod 600 deploy/.env.production
```

Điền `ADMIN_EMAILS` bằng danh sách email phân cách dấu phẩy. Tài khoản chỉ trở
thành System Admin sau khi đăng nhập với đúng email trong allowlist; thay đổi env
cần recreate container server. Không commit `deploy/.env.production`.

### 7.2 Khởi chạy và xác minh HTTPS

```bash
docker compose --env-file deploy/.env.production \
  -f deploy/docker-compose.production.yml config --quiet
docker compose --env-file deploy/.env.production \
  -f deploy/docker-compose.production.yml up -d --build
docker compose --env-file deploy/.env.production \
  -f deploy/docker-compose.production.yml ps
curl -fsS "https://<API_DOMAIN>/v1/health/live"
curl -fsS "https://<API_DOMAIN>/v1/health/ready"
```

Caddy tự cấp và gia hạn chứng thư. Không expose trực tiếp port PostgreSQL, Redis,
MinIO hoặc NestJS ra Internet. Bucket vẫn private; Caddy chỉ chuyển tiếp request
đã mang query signature do server phát hành.

### 7.3 Rate limit và kiểm duyệt

`RATE_LIMIT_MAX` là số request tối đa trong `RATE_LIMIT_TTL_SECONDS`; production
mặc định 100 request/60 giây trên mỗi tracker của Nest Throttler. Response vượt
ngưỡng là HTTP 429 với `error.code=RATE_LIMITED`. Reverse proxy/CDN phải giữ IP
client tin cậy; server chỉ trust một proxy hop trong production.

Các API kiểm duyệt đều cần Bearer token và `ADMIN_EMAILS`:

```text
GET  /v1/admin/reports
GET  /v1/admin/reports/{reportId}/media
POST /v1/admin/reports/{reportId}/resolve  {"action":"REMOVE"|"DISMISS"}
```

Truy cập media ghi `ADMIN_MEDIA_ACCESSED`. `REMOVE` soft-delete share, đóng toàn
bộ report đang mở và xoá object best-effort; `DISMISS` chỉ đóng report hiện tại.

### 7.4 Backup PostgreSQL và MinIO

Backup phải được lưu/mã hoá ngoài máy chủ. Script tạo PostgreSQL custom dump,
archive MinIO và checksum SHA-256 có cùng timestamp:

```bash
sudo install -d -m 700 /srv/backups/studysnap
sh deploy/backup.sh /srv/backups/studysnap
cd /srv/backups/studysnap
sha256sum -c checksums-<TIMESTAMP>.sha256
```

Lên lịch hằng ngày bằng systemd timer/cron, theo dõi tuổi backup và sao chép sang
object storage độc lập. RPO mục tiêu ban đầu là 24 giờ.

### 7.5 Restore drill và rollback

Restore là thao tác phá huỷ dữ liệu đích, vì vậy chỉ thực hiện trên môi trường
tách biệt trước. Hai đường dẫn phải tuyệt đối và biến xác nhận phải khớp chính
xác:

```bash
sha256sum -c /srv/backups/studysnap/checksums-<TIMESTAMP>.sha256
CONFIRM_RESTORE=studysnap-production sh deploy/restore.sh \
  /srv/backups/studysnap/postgres-<TIMESTAMP>.dump \
  /srv/backups/studysnap/minio-<TIMESTAMP>.tar.gz
docker compose --env-file deploy/.env.production \
  -f deploy/docker-compose.production.yml restart server
curl -fsS "https://<API_DOMAIN>/v1/health/ready"
```

Sau restore, đăng nhập tài khoản test, mở feed, xin signed media URL và đối chiếu
số lượng share/object. Ghi lại RTO thực tế. Rollback ứng dụng bằng image tag đã
biết tốt; không rollback migration bằng cách sửa migration cũ—khôi phục database
từ backup nếu migration mới không tương thích.
