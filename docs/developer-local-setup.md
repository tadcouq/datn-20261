# StudySnap — hướng dẫn chạy Server và Client cho Developer

Tài liệu này dành cho môi trường local development. Các lệnh được chạy từ thư
mục gốc của repository, trừ khi có ghi chú khác.

## 1. Mô hình chạy local

StudySnap gồm hai tiến trình độc lập:

| Phần | Công nghệ | Địa chỉ local mặc định |
| --- | --- | --- |
| Client | Expo/React Native development build | Metro `http://localhost:8081` |
| Server | NestJS | `http://localhost:3000/v1` |
| PostgreSQL | Docker | `localhost:5432` |
| Redis | Docker | `localhost:6379` |
| MinIO S3 API | Docker | `http://localhost:19000` |
| MinIO Console | Docker | `http://localhost:19001` |

Thư viện ảnh cũ (Photo v1) chỉ đọc dữ liệu local; luồng học v2 bắt buộc đăng nhập và cần Server cho Course/Week, Deck, Capture (luôn gắn môn học), matching, Card và gia sư AI.

Hai cách chạy Server: NestJS watch mode với hạ tầng Docker (mục 3, để sửa code) hoặc cả stack trong Docker
(`docker compose --profile app up -d --build`, project `studysnap-local`: postgres, redis, minio, api,
deck-worker; xem [deployment.md](deployment.md)). Deck PDF/PPTX cần LibreOffice và Poppler, có sẵn trong image
Docker; chạy `pnpm dev:server` ngoài Docker thì cài bằng `scripts/setup-server.sh native`. Gia sư AI cần
CLI `claude`/`codex` và đăng nhập trong `/admin`, dễ nhất là dùng stack Docker. Sau khi kéo code mới phải
build lại image `api` và `deck-worker` để migration chạy.

## 2. Yêu cầu chung và cài đặt lần đầu

Yêu cầu:

- Git;
- Node.js 22 LTS;
- Corepack và pnpm 10.19.0;
- Docker Engine/Desktop với Docker Compose v2;
- tối thiểu 10 GB trống cho dependencies, Docker images và simulator.

Kiểm tra công cụ:

```bash
node --version              # v22.x
corepack --version
docker --version
docker compose version
```

Cài dependencies đúng phiên bản lockfile:

```bash
corepack enable
corepack prepare pnpm@10.19.0 --activate
pnpm install --frozen-lockfile
```

Tạo file môi trường. Hai file `.env` không được commit:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Các secret mẫu trong `server/.env.example` chỉ dùng local. Với môi trường dùng
chung, thay bằng hai giá trị khác nhau:

```bash
openssl rand -base64 48
openssl rand -base64 48
```

## 3. Chạy riêng phần Server

### 3.1 Khởi động hạ tầng

```bash
pnpm infra:up
pnpm infra:status
```

Trạng thái mong đợi: `postgres`, `redis`, `minio` là `healthy`; `minio-init`
chạy xong với exit code 0. Nếu container chưa sẵn sàng:

```bash
docker compose logs --tail=100 postgres redis minio minio-init
```

Không chạy `docker compose down -v` trong thao tác hằng ngày vì `-v` xoá toàn bộ
database và object local.

### 3.2 Kiểm tra biến môi trường Server

Giữ các giá trị sau nếu NestJS chạy trực tiếp trên cùng máy với Docker:

```env
DATABASE_URL=postgresql://studysnap:studysnap_dev@localhost:5432/studysnap?schema=public
REDIS_URL=redis://localhost:6379/0
S3_ENDPOINT=http://localhost:19000
S3_PUBLIC_ENDPOINT=http://localhost:19000
```

`S3_ENDPOINT` là địa chỉ Server dùng để ghi file. `S3_PUBLIC_ENDPOINT` được nhúng
vào signed URL trả về Client; vì vậy nó cũng phải truy cập được từ máy chạy
Client.

### 3.3 Generate Prisma, migrate và seed

```bash
pnpm --filter @studysnap/server prisma:generate
pnpm --filter @studysnap/server prisma:migrate
pnpm --filter @studysnap/server db:seed
```

Khi Prisma hỏi tên migration, chỉ nhập tên khi bạn chủ động thay đổi schema.
Migration đã commit sẽ tự chạy trước. Seed có thể chạy lại an toàn.

Tài khoản local:

```text
owner@studysnap.local  / StudySnapDev123!
member@studysnap.local / StudySnapDev123!
```

`owner@studysnap.local` nằm trong `ADMIN_EMAILS` mặc định và có quyền System
Admin. Đây là quyền hệ thống của server.

### 3.4 Chạy NestJS ở watch mode

```bash
pnpm dev:server
```

Giữ terminal này mở. Xác minh từ terminal khác:

```bash
curl -fsS http://localhost:3000/v1/health/live
curl -fsS http://localhost:3000/v1/health/ready
```

Kết quả `/ready` phải có `status: ready`. Kiểm tra login:

```bash
curl -sS http://localhost:3000/v1/auth/login \
  -H 'Content-Type: application/json' \
  --data '{"email":"owner@studysnap.local","password":"StudySnapDev123!"}'
```

Không đưa access/refresh token từ response vào issue, log hoặc screenshot.

### 3.5 Dừng Server và hạ tầng

- Dừng NestJS: nhấn `Ctrl+C` tại terminal Server.
- Dừng container nhưng giữ dữ liệu:

```bash
pnpm infra:down
```

- Chỉ reset toàn bộ local data khi thực sự cần:

```bash
docker compose down -v
pnpm infra:up
pnpm --filter @studysnap/server prisma:migrate
pnpm --filter @studysnap/server db:seed
```

## 4. Chạy riêng phần Client

### 4.1 Chọn URL Server

Sửa `EXPO_PUBLIC_API_BASE_URL` trong `client/.env` theo nơi Client chạy:

| Nơi chạy Client | API URL |
| --- | --- |
| iPhone Simulator trên cùng Mac | `http://localhost:3000/v1` |
| Android Emulator | `http://10.0.2.2:3000/v1` |
| iPhone/Android thật cùng Wi-Fi | `http://<LAN_IP_MAY_SERVER>:3000/v1` |
| Server staging | `https://<API_DOMAIN>/v1` |

Ví dụ cho iPhone Simulator:

```env
EXPO_PUBLIC_API_BASE_URL=http://localhost:3000/v1
EXPO_PUBLIC_APP_ENV=development
EXPO_PUBLIC_ENABLE_AI=false
```

Sau khi đổi `.env`, dừng Metro và chạy lại. Biến `EXPO_PUBLIC_*` được đóng vào
bundle và không được chứa secret.

### 4.2 Development build và Metro

StudySnap dùng native modules như Camera, SQLite, SecureStore và Notifications,
vì vậy workflow chuẩn là Expo development build, không dựa vào Expo Go.

Lần đầu trên mỗi native platform, build và cài app bằng `run:ios` hoặc
`run:android`. Những lần sau chỉ cần chạy Metro nếu native dependencies và
`app.json` không đổi:

```bash
pnpm dev:client
```

Trong terminal Metro:

- nhấn `i` để mở development build trên iOS Simulator;
- nhấn `a` để mở Android Emulator;
- nhấn `r` để reload;
- nhấn `j` để mở debugger.

Nếu Metro dùng cache cũ:

```bash
pnpm --filter @studysnap/client exec expo start --dev-client --clear
```

## 5. Chạy trên iPhone Simulator ở macOS

### 5.1 Chuẩn bị Xcode

Cài Xcode đầy đủ từ App Store, không chỉ Command Line Tools. Mở Xcode ít nhất
một lần để cài component và chấp nhận license. Sau đó chạy:

```bash
sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer
sudo xcodebuild -runFirstLaunch
xcodebuild -version
xcrun simctl list devices available
```

Trong Xcode → Settings → Platforms, cài ít nhất một iOS Simulator runtime. Có
thể mở Simulator thủ công:

```bash
open -a Simulator
```

Với Xcode 27 cửa sổ simulator là `DeviceHub.app` (trong `Xcode.app/Contents/Applications`); dùng nó nếu
`Simulator.app` không mở được cửa sổ.

Apple Silicon và Intel Mac đều dùng được. Không chạy iOS Simulator trên Windows
hoặc Linux.

### 5.2 Chạy Server trên cùng Mac

Terminal 1:

```bash
pnpm infra:up
pnpm --filter @studysnap/server prisma:migrate
pnpm --filter @studysnap/server db:seed
pnpm dev:server
```

Xác nhận `http://localhost:3000/v1/health/ready` hoạt động trước khi mở Client.
Với Simulator trên cùng Mac, giữ:

```env
EXPO_PUBLIC_API_BASE_URL=http://localhost:3000/v1
```

StudySnap chỉ cho phép local networking qua ATS, không bật
`NSAllowsArbitraryLoads`. Production vẫn bắt buộc HTTPS.

### 5.3 Build development app lần đầu

Terminal 2:

```bash
pnpm dev:client:ios
```

Lệnh này chạy `expo run:ios`, generate thư mục native `client/ios/`, cài pods,
build bằng Xcode và cài StudySnap vào simulator đang chọn. `client/ios/` là file
sinh cục bộ và đã được gitignore.

Để chọn simulator cụ thể:

```bash
pnpm --filter @studysnap/client exec expo run:ios --device
```

Chọn một thiết bị trong danh sách tương tác. Nếu thiết bị chưa boot:

```bash
xcrun simctl boot "iPhone 17"
open -a Simulator
```

Thay tên bằng thiết bị thực sự xuất hiện trong `xcrun simctl list devices
available`. Nếu build báo lỗi CocoaPods, chạy:

```bash
(cd client && pnpm dlx pod-install)
pnpm dev:client:ios
```

### 5.4 Những lần chạy tiếp theo

Khi không đổi native dependency/plugin/app config:

```bash
pnpm dev:client
```

Nhấn `i` trong Metro. Build lại bằng `pnpm dev:client:ios` khi:

- thêm hoặc nâng version package native;
- thay `plugins`, `ios.infoPlist` hoặc bundle identifier trong `app.json`;
- xoá `client/ios` hoặc xoá app khỏi simulator;
- development build và JavaScript bundle không còn tương thích.

### 5.5 Phạm vi test được trên Simulator

Có thể test trước trên Simulator:

- khởi động app, routing và theme;
- SQLite migrations, Library, Review, Progress và Settings;
- đăng ký/login, refresh session, đăng xuất/xóa tài khoản khi Server đang chạy;
- app restart, dữ liệu local, SecureStore và phần lớn local notifications;
- trạng thái offline/online qua Network Link Conditioner hoặc tắt Server.

Giới hạn bắt buộc phải biết:

- iPhone Simulator không có camera vật lý. Màn Capture dùng `expo-camera`, nên
  luồng chụp thật, permission camera và chất lượng ảnh phải test trên iPhone thật;
- remote push notification không đại diện cho thiết bị thật. StudySnap hiện dùng
  local notification, nhưng background delivery vẫn phải UAT trên máy thật;
- hiệu năng I/O, low-storage, timezone và app lifecycle không phản ánh hoàn toàn
  thiết bị thật.

Simulator là gate nhanh trước device UAT, không thay thế device UAT.

### 5.6 Reset app và xem log iOS

Xoá riêng app StudySnap và toàn bộ SQLite/SecureStore local của app:

```bash
xcrun simctl uninstall booted app.studysnap.mobile
pnpm dev:client:ios
```

Reset toàn bộ simulator là thao tác phá huỷ dữ liệu của mọi app trong simulator:

```bash
xcrun simctl shutdown all
xcrun simctl erase all
```

Chỉ dùng `erase all` khi reset app riêng không giải quyết được lỗi.

Xem log StudySnap:

```bash
xcrun simctl spawn booted log stream \
  --level debug \
  --predicate 'processImagePath CONTAINS "StudySnap"'
```

## 6. Client và Server chạy trên hai máy khác nhau

Nếu Server chạy ở máy A và iPhone thật/Client chạy ở máy B:

1. Hai máy phải cùng mạng và không bật client isolation.
2. Lấy LAN IP máy A, ví dụ `192.168.1.20`.
3. Đổi `client/.env`:

```env
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.20:3000/v1
```

4. Đổi `server/.env` để signed URL MinIO truy cập được từ Client:

```env
S3_PUBLIC_ENDPOINT=http://192.168.1.20:19000
```

5. Cho phép inbound TCP `3000` và `19000` trên firewall máy A.
6. Restart Server và Metro sau khi đổi env.

Không đổi `S3_ENDPOINT` nếu Server vẫn chạy trực tiếp trên máy A. Native app
không chịu browser CORS; `CORS_ORIGINS` chỉ cần cho Expo Web/admin web.

## 7. Checklist chạy hằng ngày

Terminal Server:

```bash
pnpm infra:up
pnpm dev:server
```

Terminal Client trên Mac:

```bash
pnpm dev:client
# nhấn i; nếu chưa có development build thì chạy pnpm dev:client:ios
```

Trước khi giao code:

```bash
pnpm typecheck
pnpm test
pnpm build
docker compose config --quiet
```

## 8. Lỗi thường gặp

| Lỗi | Nguyên nhân thường gặp | Cách xử lý |
| --- | --- | --- |
| `ECONNREFUSED localhost:3000` | Server chưa chạy hoặc `/ready` chưa đạt | Chạy `pnpm dev:server`, kiểm tra health và Docker |
| Login được nhưng thumbnail slide không tải | `S3_PUBLIC_ENDPOINT` không truy cập được từ Client | Dùng localhost cho Simulator cùng Mac hoặc LAN IP cho máy khác |
| Metro mở nhưng báo không có development build | Chưa chạy native build | Chạy `pnpm dev:client:ios` |
| iOS build không tìm thấy simulator | Chưa cài runtime hoặc chưa boot device | Xcode Settings → Platforms; chạy `open -a Simulator` |
| `xcodebuild` dùng sai Xcode | `xcode-select` đang trỏ Command Line Tools | Chạy `sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer` |
| Pod install/build lỗi sau khi đổi plugin | Native project/cache cũ | Dừng Metro, chạy lại `expo run:ios`; khi cần xoá `client/ios` rồi regenerate |
| Camera đen/không dùng được trên Simulator | Simulator không có camera vật lý | Test phần còn lại trên Simulator; dùng iPhone thật cho Capture |
| Biến `.env` mới không có tác dụng | Metro giữ bundle/cache cũ | Restart Metro; dùng `expo start --dev-client --clear` |
| Android gọi `localhost` thất bại | `localhost` là emulator | Dùng `http://10.0.2.2:3000/v1` |
| Prisma không kết nối PostgreSQL | Container chưa healthy hoặc port bị chiếm | `docker compose ps`, xem logs, giải phóng port 5432 |
| HTTP 429 | Vượt rate limit local | Chờ hết TTL hoặc điều chỉnh `RATE_LIMIT_*` trong `server/.env` rồi restart |

Khi báo lỗi API, cung cấp HTTP status, `error.code` và `traceId`; không gửi token,
password, signed media URL hoặc nội dung ảnh.

## Dev mode trong ứng dụng

Mở **Cài đặt** ở đầu bất kỳ tab nào → mục **Dev mode** để vào trang cài đặt phụ. Tính năng có trong cả
bản release, không phụ thuộc `__DEV__`. URL mặc định vẫn lấy từ
`EXPO_PUBLIC_API_BASE_URL` của bản build.

1. Nhập URL API đầy đủ (ô URL luôn cho sửa, sửa sẽ tự bật Dev mode), gồm prefix (mặc định `/v1`), ví dụ
   `http://192.168.1.10:3000/v1` hoặc `https://test.example.com/v1`.
2. Chọn **Kiểm tra kết nối** để thử URL đang nhập trước khi lưu. Hai dòng trạng
   thái kiểm tra `/health/live` và `/health/ready`, có độ trễ và thời điểm đo.
   Chỉ phản hồi đúng envelope StudySnap mới được coi là thành công. Ready
   kiểm tra PostgreSQL, Redis và MinIO qua backend.
3. Chọn **Lưu và áp dụng** (chỉ bật khi có thay đổi). Trang giữ nguyên, đọc lại
   cấu hình đã lưu và cập nhật dòng **Đang dùng**. Nếu URL thực tế đổi, ứng dụng yêu cầu xác nhận đăng
   xuất. Ảnh gốc/lịch ôn không bị xóa; dữ liệu cache của tài khoản cũ bị xoá khi
   một tài khoản khác đăng nhập. Đang request/refresh token/đồng bộ
   thì thao tác đổi server bị từ chối để tránh gửi nhầm tác vụ/token.
4. Chọn **Mặc định**, rồi **Lưu và áp dụng** để quay về URL của bản build.

URL được lưu trên thiết bị, giữ qua lần mở app; kiểm tra health không gửi
Authorization, không đăng nhập và không tự lưu. Chỉ dùng máy chủ tin cậy:
đăng nhập sau khi đổi URL sẽ gửi thông tin đăng nhập tới máy chủ được chọn.

Điện thoại cần truy cập được IP của host Docker và cổng đã publish, không dùng
hostname nội bộ Compose (`server`, `postgres`) hoặc localhost của máy tính.
Trên điện thoại, localhost là điện thoại. Với server internet, dùng HTTPS có
chứng chỉ hợp lệ. Dev mode không vượt qua ATS/cleartext policy: HTTP có thể bị
chặn trên bản release; cấu hình iOS hiện chỉ cho local networking. Muốn thử
HTTP tùy ý cần bản build dành cho kiểm thử với chính sách native phù hợp,
hoặc đặt reverse proxy HTTPS trước Docker. Không bật cleartext toàn cục trong
bản phát hành chỉ vì có công tắc Dev mode. Nếu chạy web, còn phải cấu hình
CORS ở backend và tránh mixed content HTTPS→HTTP.

### Kiểm tra thủ công trước phát hành

- API đúng + DB chạy: cả hai dòng thành công; tắt DB: live thành công, ready lỗi.
- Sai port, offline, TLS sai: hiển thị lỗi; hết 5 giây phải thoát trạng thái chờ.
- URL trả HTML/JSON khác dù HTTP 200: thất bại, không báo kết nối giả.
- Sửa URL sau khi đo: xóa kết quả cũ; hủy xác nhận: URL đang dùng không đổi.
- Đổi server khi đã đăng nhập và có tác vụ chờ: không gửi token/job cũ sang
  server mới; app quay về màn đăng nhập. Đang đồng bộ: không cho đổi.
- Đóng/mở app: giữ lựa chọn; tắt Dev mode và lưu: trở về mặc định.
- Xóa dữ liệu học tập: vẫn giữ cấu hình server, tránh đưa session sang host khác.
- Thử trên iPhone và Android thật cùng LAN, sau đó thử API HTTPS trên internet.


## Web local

Chạy `pnpm dev:client:web`, build bằng `pnpm build:web` (output `client/dist`).
Metro đã nhận `.wasm` và gửi các header cần cho SQLite worker:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Khi host bản export, cấu hình cả hai header trên static server, phục vụ WASM
với MIME `application/wasm`, và fallback route về `index.html`. Dùng HTTPS
(hoặc localhost) cho các API trình duyệt yêu cầu secure context. Kiểm tra
`crossOriginIsolated` trước khi đánh giá lỗi SQLite. Header cô lập origin
có thể ảnh hưởng ảnh/tài nguyên từ server khác; cần QA riêng phần ảnh tải từ server.

Web chưa đạt parity mobile: nhắc ôn nền chỉ hỗ trợ iOS/Android. Đã có adapter
lưu ảnh vào SQLite, tải JSON, session theo tab và hộp xác nhận; còn cần QA
runtime trên trình duyệt. Có nút chọn JPEG/PNG/WebP tối đa 20 MB khi chưa cấp
camera. Session web giữ qua reload bằng sessionStorage; đóng tab có thể cần
đăng nhập lại. Export metadata không kèm bytes ảnh. Dữ liệu học tập web phụ
thuộc quota/lưu trữ của trình duyệt; cần đo với thư viện lớn trước pilot.
Kế hoạch và checkpoint hiện hành: [MVP iPhone-first](iphone-first-mvp-implementation-steps.md), [traceability](trace.md) và [readiness](mvp-readiness.md).
