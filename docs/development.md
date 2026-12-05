# StudySnap — hướng dẫn phát triển (Server, Client, iOS)

Tài liệu cho môi trường local development. Các lệnh chạy từ thư mục gốc repository, trừ khi có ghi chú
khác. Triển khai production xem [deployment.md](deployment.md).

## 1. Mô hình chạy local

| Phần | Công nghệ | Địa chỉ local mặc định |
| --- | --- | --- |
| Client | Expo/React Native development build | Metro `http://localhost:8081` |
| Server | NestJS | `http://localhost:3000/v1` |
| PostgreSQL | Docker | `localhost:5432` |
| Redis | Docker | `localhost:6379` |
| MinIO S3 API | Docker | `http://localhost:19000` |
| MinIO Console | Docker | `http://localhost:19001` |

Luồng học v2 bắt buộc đăng nhập và cần Server (Course/Week, Deck, Capture luôn gắn môn học, matching, Card,
gia sư AI). Thư viện ảnh cũ (Photo v1) chỉ đọc dữ liệu local.

Hai cách chạy Server:

- NestJS watch mode với hạ tầng Docker (mục 3, để sửa code).
- Cả stack trong Docker: `docker compose --profile app up -d --build` (project `studysnap-local`: postgres,
  redis, minio, api, deck-worker). Hợp khi cho iPhone cùng Wi-Fi thử: `scripts/setup-server.sh local`. Sau khi
  kéo code mới phải build lại image `api` và `deck-worker` để migration chạy, nếu không API thiếu cột/bảng.

Deck PDF/PPTX cần LibreOffice và Poppler, có sẵn trong image Docker (build dừng với lỗi nếu thiếu). Chạy
`pnpm dev:server` ngoài Docker thì cài bằng `scripts/setup-server.sh native` (hoặc `sh scripts/install-deck-tools.sh`;
hỗ trợ apt, dnf, apk, brew). Trên macOS đặt `LIBREOFFICE_BIN=/Applications/LibreOffice.app/Contents/MacOS/soffice`
trong `server/.env`. Gia sư AI cần CLI `claude`/`codex` và đăng nhập trong `/admin`, dễ nhất là dùng stack Docker
(xem [deployment.md](deployment.md)).

## 2. Yêu cầu chung và cài đặt lần đầu

Yêu cầu: Git, Node.js 22 LTS, Corepack với pnpm 10.19.0, Docker Engine/Desktop với Compose v2, tối thiểu 10 GB
trống. Kiểm tra: `node --version` (v22.x), `docker compose version`.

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

Secret mẫu trong `server/.env.example` chỉ dùng local; môi trường dùng chung thì thay bằng hai giá trị riêng
từ `openssl rand -base64 48`.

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

Không chạy `docker compose down -v` trong thao tác hằng ngày vì `-v` xoá toàn bộ dữ liệu local.

### 3.2 Kiểm tra biến môi trường Server

Giữ các giá trị sau nếu NestJS chạy trực tiếp trên cùng máy với Docker:

```env
DATABASE_URL=postgresql://studysnap:studysnap_dev@localhost:5432/studysnap?schema=public
REDIS_URL=redis://localhost:6379/0
S3_ENDPOINT=http://localhost:19000
```

`S3_ENDPOINT` là địa chỉ Server dùng để đọc/ghi file. Client không gọi MinIO: ảnh slide đi qua API
(`GET /v1/media`), nên `S3_PUBLIC_ENDPOINT` không còn cần (vẫn được chấp nhận để file `.env` cũ hợp lệ).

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

Giữ terminal này mở. Xác minh: `curl -fsS http://localhost:3000/v1/health/live` và `.../health/ready` (phải có
`status: ready`). Kiểm tra login:

```bash
curl -sS http://localhost:3000/v1/auth/login -H 'Content-Type: application/json' \
  --data '{"email":"owner@studysnap.local","password":"StudySnapDev123!"}'
```

Không đưa access/refresh token vào issue, log hoặc screenshot.

### 3.5 Dừng Server và hạ tầng

`Ctrl+C` dừng NestJS; `pnpm infra:down` dừng container nhưng giữ dữ liệu. Chỉ khi cần reset toàn bộ dữ liệu
local (xoá database và object): `docker compose down -v`, rồi `pnpm infra:up`, `prisma:migrate`, `db:seed`.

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

StudySnap dùng native modules (Camera, SQLite, SecureStore, Notifications) nên dùng Expo development build,
không dùng Expo Go. Lần đầu trên mỗi platform build bằng `run:ios`/`run:android`; sau đó chỉ cần
`pnpm dev:client` nếu native dependencies và `app.json` không đổi. Trong Metro: `i` mở iOS Simulator, `a` mở
Android Emulator, `r` reload, `j` debugger. Cache cũ: `pnpm --filter @studysnap/client exec expo start --dev-client --clear`.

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

Với Xcode 27.2 cửa sổ simulator là `/Applications/Xcode.app/Contents/Applications/DeviceHub.app`; dùng nó nếu
`Simulator.app` không mở được cửa sổ.

### 5.2 Chạy Server trên cùng Mac

Chạy Server như mục 3 (`pnpm infra:up`, migrate, seed, `pnpm dev:server`), xác nhận
`http://localhost:3000/v1/health/ready` rồi mở Client với `EXPO_PUBLIC_API_BASE_URL=http://localhost:3000/v1`.
StudySnap chỉ cho phép local networking qua ATS, không bật `NSAllowsArbitraryLoads`; production bắt buộc HTTPS.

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

Không đổi native dependency/plugin/app config thì chỉ `pnpm dev:client` rồi nhấn `i`. Build lại bằng
`pnpm dev:client:ios` khi thêm hoặc nâng package native, đổi `plugins`, `ios.infoPlist` hay bundle identifier
trong `app.json`, xoá `client/ios` hoặc app khỏi simulator.

### 5.5 Phạm vi test được trên Simulator

Test được: khởi động, routing, theme, SQLite migrations, Hôm nay/Môn học/Chụp/Thẻ ôn/Ôn tập/Hiệu suất/AI/Cài đặt, thiết lập lần đầu, đăng ký/login/refresh/
xoá tài khoản, restart app, SecureStore, local notifications, offline/online (tắt Server). Không thay được
device UAT: Simulator không có camera vật lý (luồng Capture, permission, chất lượng ảnh phải test trên iPhone
thật), background delivery của thông báo, hiệu năng I/O, low-storage, timezone và app lifecycle.

### 5.6 Reset app và xem log iOS

```bash
xcrun simctl uninstall booted app.studysnap.mobile      # xoá app, SQLite và SecureStore của app
xcrun simctl shutdown all && xcrun simctl erase all     # phá huỷ dữ liệu mọi app, chỉ dùng khi cần
xcrun simctl spawn booted log stream --level debug --predicate 'processImagePath CONTAINS "StudySnap"'
```

## 6. Build iOS

Đã kiểm chứng 13/11/2026 với Xcode 27.2. `client/ios` là thư mục sinh, không nằm trong repo:

```bash
cd client && npx expo prebuild --platform ios
```

### 6.1 Simulator, bản Release

Biến `EXPO_PUBLIC_*` đóng vào bundle lúc build:

```bash
export EXPO_PUBLIC_API_BASE_URL=http://localhost:3000/v1
export EXPO_PUBLIC_APP_ENV=development
xcodebuild -workspace client/ios/StudySnap.xcworkspace -scheme StudySnap -configuration Release \
  -sdk iphonesimulator -destination id=<UDID> -derivedDataPath <dd> \
  CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= PROVISIONING_PROFILE_SPECIFIER= build
xcrun simctl install <UDID> <dd>/Build/Products/Release-iphonesimulator/StudySnap.app
xcrun simctl launch <UDID> app.studysnap.mobile
```

`<UDID>` lấy từ `xcrun simctl list devices available`. Mở cửa sổ simulator bằng
`/Applications/Xcode.app/Contents/Applications/DeviceHub.app`.

Kiểm tra nhanh bằng deep link:

```bash
xcrun simctl openurl <UDID> studysnap://courses/new
```

Các đường dẫn khác: `courses`, `courses/<id>`, `tutor/<id>`, `tutor/plan/<id>`, `performance`, `performance?courseId=<id>`, `ai`, `settings`, `developer-settings`. Màn `welcome`/`setup-ai` chỉ mở được theo trạng thái đăng nhập (nhóm route được bảo vệ).

Simulator không có công cụ chạm tự động; chạm bằng AppleScript vào cửa sổ DeviceHub chỉ dùng khi không ai đang dùng máy (cú chạm có thể rơi vào cửa sổ khác).

### 6.2 IPA không ký

Dùng IP LAN của máy Server và tắt AI phía app:

```bash
export EXPO_PUBLIC_API_BASE_URL=http://<LAN IP>:3000/v1
export EXPO_PUBLIC_APP_ENV=development
export EXPO_PUBLIC_ENABLE_AI=false
xcodebuild -workspace client/ios/StudySnap.xcworkspace -scheme StudySnap -configuration Release \
  -destination generic/platform=iOS -archivePath <a>.xcarchive \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" archive
mkdir -p Payload ../studysnap-ipa && cp -R <a>.xcarchive/Products/Applications/StudySnap.app Payload/
zip -r ../studysnap-ipa/StudySnap-unsigned.ipa Payload
```

IPA phải chứa `Payload/StudySnap.app` ở gốc file zip; ký lại bằng công cụ sideload khi cài lên iPhone.
Build ký bằng personal team từ prebuild mới sẽ thất bại vì Push và App Group không được personal team hỗ trợ.
App có `react-native-svg` (native): khi đổi native dependency phải build lại, không chỉ tải lại JS.

## 7. Client và Server chạy trên hai máy khác nhau

Nếu Server chạy ở máy A và iPhone thật/Client chạy ở máy B:

1. Hai máy phải cùng mạng và không bật client isolation.
2. Lấy LAN IP máy A (ví dụ `192.168.1.20`), rồi đặt `EXPO_PUBLIC_API_BASE_URL=http://192.168.1.20:3000/v1` trong
   `client/.env`. Ảnh đi qua API nên không cần mở MinIO cho Client.
3. Cho phép inbound TCP `3000` trên firewall máy A; restart Server và Metro.

IP LAN đổi theo mạng Wi-Fi, nên URL đóng trong IPA hay hỏng. Hai cách ổn định hơn khi cả hai máy có Tailscale:

| Cách | URL API trong app | Ghi chú |
|---|---|---|
| IP Tailscale | `http://100.x.y.z:3000/v1` (`tailscale ip -4`) | Không đổi theo Wi-Fi. HTTP thường: chưa thử trên iPhone thật xem ATS có cho IP dải 100.64/10 không. |
| HTTPS Tailscale | `https://<máy>.<tailnet>.ts.net/v1` | Chạy `scripts/tailscale-https.sh` trên máy A (xem [deployment](deployment.md)). Cách nên dùng. |

`http://<máy>.<tailnet>.ts.net` (HTTP với tên đầy đủ) bị iOS chặn; màn kiểm tra kết nối báo rõ và gợi ý https.

Không đổi `S3_ENDPOINT` nếu Server chạy trực tiếp trên máy A. Native app không chịu browser CORS;
`CORS_ORIGINS` chỉ cần cho Expo Web/admin web.

## 8. Checklist chạy hằng ngày

Terminal Server: `pnpm infra:up` rồi `pnpm dev:server`. Terminal Client: `pnpm dev:client`, nhấn `i`
(chưa có development build thì chạy `pnpm dev:client:ios`).

Trước khi giao code:

```bash
pnpm typecheck
pnpm test
pnpm build
docker compose config --quiet
```

## 9. Lỗi thường gặp

| Lỗi | Nguyên nhân thường gặp | Cách xử lý |
| --- | --- | --- |
| `ECONNREFUSED localhost:3000` | Server chưa chạy hoặc `/ready` chưa đạt | Chạy `pnpm dev:server`, kiểm tra health và Docker |
| Login được nhưng thumbnail slide không tải | Server cũ (trước 29/11/2026) ký ảnh bằng `S3_PUBLIC_ENDPOINT` (mặc định localhost) | Build lại image `api`: ảnh giờ đi qua API |
| Kiểm tra kết nối báo "iOS chặn HTTP tới tên miền đầy đủ" | URL dạng `http://<tên>.ts.net` hoặc domain qua HTTP | Dùng `https://` (`scripts/tailscale-https.sh`) hoặc IP |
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

## 10. Đổi máy chủ trong ứng dụng

Lần mở đầu, bước 2 của thiết lập (`/welcome`) nhập và kiểm tra địa chỉ máy chủ, kèm lời khuyên khi lỗi (Tailscale, HTTP bị iOS chặn, cùng Wi-Fi). Sau đó dùng **Cài đặt → Máy chủ** (công tắc **Dùng máy chủ khác**). Tính năng có cả trong bản release; URL mặc định vẫn
là `EXPO_PUBLIC_API_BASE_URL` của bản build.

1. Nhập URL API đầy đủ gồm prefix (ví dụ `http://192.168.1.10:3000/v1`); sửa ô URL sẽ tự bật tuỳ chọn này. Dùng được IP LAN, IP Tailscale `100.x` hoặc `https://<máy>.ts.net/v1` (`scripts/tailscale-https.sh`).
2. **Kiểm tra kết nối** thử `/health/live` và `/health/ready` (độ trễ, thời điểm đo; chỉ phản hồi đúng
   envelope StudySnap mới tính là thành công; không gửi Authorization, không tự lưu).
3. **Lưu và áp dụng**. Nếu URL đổi, app yêu cầu xác nhận đăng xuất; cache của tài khoản cũ bị xoá khi tài khoản
   khác đăng nhập. Đang request, refresh token hoặc đồng bộ thì thao tác đổi server bị từ chối.
4. **Mặc định** rồi **Lưu và áp dụng** để quay về URL của bản build.

URL lưu trên thiết bị. Chỉ dùng máy chủ tin cậy vì đăng nhập sau khi đổi URL gửi thông tin tới máy đó.
Điện thoại phải truy cập được IP của host Docker và cổng đã publish (không dùng hostname Compose hay
localhost của máy tính). Server internet phải dùng HTTPS hợp lệ; tuỳ chọn này không vượt qua ATS: cấu hình iOS
hiện chỉ cho local networking, nên HTTP tuỳ ý có thể bị chặn trên bản release. Web còn cần CORS phía backend.

## 11. Web local

Chạy `pnpm dev:client:web`, build bằng `pnpm build:web` (output `client/dist`).
Metro đã nhận `.wasm` và gửi các header cần cho SQLite worker:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Khi host bản export, cấu hình cả hai header trên static server, phục vụ WASM với MIME `application/wasm` và
fallback route về `index.html`. Kiểm tra `crossOriginIsolated` trước khi đánh giá lỗi SQLite; header cô lập
origin có thể ảnh hưởng ảnh tải từ server khác.

Web chưa đạt parity mobile: nhắc ôn nền chỉ hỗ trợ iOS/Android; còn cần QA runtime trên trình duyệt. Có nút chọn
JPEG/PNG/WebP tối đa 20 MB khi chưa cấp camera. Session web giữ qua reload bằng sessionStorage (đóng tab có thể
cần đăng nhập lại); export metadata không kèm bytes ảnh; dữ liệu phụ thuộc quota của trình duyệt.
