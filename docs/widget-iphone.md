# Widget iPhone — bản đầu

Ngày 23/10/2026. Đã triển khai và build Release cho iOS Simulator thành công.
Kiểm thử UI widget do người dùng thực hiện; chưa xác nhận chạy trên iPhone thật.

## Phạm vi làm việc

Small và Medium: StudySnap, số ảnh đến hạn tại thời điểm cập nhật, mở Ôn tập.
Medium thêm thời điểm dữ liệu được tạo. Không hiện ảnh, tên môn, ghi chú,
ID ảnh, tài khoản, token hay URL máy chủ. Không sửa dữ liệu từ widget.

| Trạng thái | Nội dung | Thao tác dự kiến |
| --- | --- | --- |
| Chưa nhận snapshot | Mở StudySnap để cập nhật | Mở ứng dụng |
| totalCount = 0 | Chụp bài đầu tiên | `studysnap:///capture` |
| dueCount = 0, có ảnh | Chưa có ảnh đến hạn | `studysnap:///review` |
| dueCount > 0 | Số ảnh đến hạn | `studysnap:///review` |
| Quá validUntil | Dữ liệu cũ, mở app để cập nhật | Mở Ôn tập |

Các URL này chưa qua kiểm thử cold/warm start; route công khai chỉ chốt sau QA.
Không dùng câu “Đã ôn xong hôm nay”: vẫn có thể có ảnh đến hạn vào cuối ngày.

## Phần dữ liệu đã có

- `client/src/widgets/review-snapshot.ts`: snapshot schemaVersion 1, generatedAt,
  validUntil, totalCount, nextDueAt và entries gồm date/dueCount.
- `review-snapshot.repository.ts`: SQL chỉ đọc next_review_at và COUNT, lọc
  deleted_at; không dùng listDuePhotos vì hàm đó giới hạn lượt ôn 10 thẻ.
- 25 entry gồm hiện tại và mỗi giờ tiếp theo trong 24 giờ. Count chính xác tại
  date của entry; thẻ đến hạn giữa hai entry có thể hiển thị chậm tới một giờ,
  chưa tính độ trễ hệ điều hành. Sau validUntil phải biểu thị dữ liệu cũ.
- Test: thư viện rỗng, chưa đến hạn, quá hạn >10, biên bằng giờ hiện tại, offset,
  DST, trường dữ liệu được phép và đầu vào không hợp lệ.
- Đã nối publisher iOS tuần tự với create/review/delete, foreground và đổi
  ngôn ngữ. Web/Android không có home-screen widget trong bản này. Chưa có
  test SQL trên SQLite runtime. Entry cuối thay count bằng trạng thái cũ.

## Phương án tích hợp

Chọn `expo-widgets` cho spike SDK 57. Tài liệu SDK 57 nêu config plugin,
App Group, development build và runtime widget tách biệt; component nhận
props, không đọc trực tiếp state/SQLite của app.
Nguồn: [Expo SDK 57 Widgets](https://docs.expo.dev/versions/v57.0.0/sdk/widgets/).

Cấu hình dự kiến: kind `StudySnapReview`, extension
`app.studysnap.mobile.widgets`, App Group `group.app.studysnap.mobile`,
families `systemSmall` và `systemMedium`. Không Live Activity/push.
Đây chưa phải entitlement đã đăng ký. Dùng phiên bản tương thích SDK 57,
không lấy mặc định SDK mới nhất; kiểm chứng package/plugin trong spike.

Repo bỏ qua `client/ios`; không chỉnh Xcode project thủ công làm nguồn chính.
Prebuild phải tái tạo được extension/entitlements. Project local hiện dùng
bundle app.studysnap.mobile, deployment target 16.4; chưa thấy DEVELOPMENT_TEAM.
Chạy prebuild trong bản sao tạm để không ghi đè native local có sẵn.

## Checklist tích hợp tiếp theo

- [x] Cài expo-widgets 57.0.27 và @expo/ui 57.0.26 (lockfile SDK 57).
- [x] Viết component widget Small/Medium, props là số lượng/chuỗi đã dịch;
  xử lý dark/light theo môi trường widget, Việt/Anh theo snapshot.
- [x] Thêm config plugin; prebuild iOS trong bản sao, kiểm tra target, App Group,
  deployment target và khả năng tái tạo lần hai.
- [x] Native publisher tuần tự: snapshot đọc sau capture/review/delete commit,
  foreground và đổi ngôn ngữ. Không để lỗi widget biến thao tác học đã lưu thành lỗi.
- [x] Xóa dữ liệu: thay timeline cũ bằng snapshot rỗng, không giữ entry cũ có count.
- [x] Tạo entry hết hiệu lực với thông báo dữ liệu cũ; không chỉ để count cuối mãi.
- [x] Build Release Simulator: app và extension đóng gói đủ ExpoWidgets.bundle.
- [ ] Người dùng thêm widget, kiểm tra Small/Medium và deep link cold/warm.
- [ ] Xác nhận App Group/provisioning/team và build máy thật.

## Kịch bản nghiệm thu

1. Cài mới, mở app một lần, thêm widget: trạng thái không ảnh.
2. Có 15 ảnh quá hạn: count 15, mở Ôn tập (dù mỗi lượt chỉ tải 10).
3. Ôn/xóa ảnh: timeline mới giảm count; xóa toàn bộ: về trạng thái không ảnh.
4. Offline/đóng app: entry theo lịch; quá 24 giờ: trạng thái cũ rõ ràng.
5. Qua nửa đêm, đổi múi giờ/DST: due timestamp UTC không thay đổi; nhãn giờ local đúng.
6. Hai theme, hai ngôn ngữ, chữ lớn: không cắt số/nút; không lộ nội dung bài học.
7. Cài lại/không snapshot/deep link cold start: không crash; nếu chưa đăng nhập, app mở màn hình đăng nhập theo auth gate hiện hành.

Chưa thực hiện các kịch bản native trên. QA web, camera, bàn phím, VoiceOver,
nhắc nền và API release vẫn là gate phát hành; không chặn chuẩn bị widget.

## Bàn giao kiểm thử

- `expo-widgets` 57.0.27, `@expo/ui` 57.0.26; giữ Expo SDK 57.
- Cấu hình prebuild tạo `app.studysnap.mobile.widgets` và App Group
  `group.app.studysnap.mobile`; đã kiểm tra prebuild hai lần không tạo target trùng.
- Patch pnpm tại `patches/expo-widgets@57.0.27.patch` sửa shell quoting cho đường
  dẫn có khoảng trắng. Plugin `client/plugins/with-quoted-ios-bundle-script.js`
  sửa quoting script bundle app khi prebuild. Không cần sửa native project tay.
- Build thành công trong `/private/tmp/studysnap-widget-chyg05be/client/ios`,
  DerivedData `/private/tmp/studysnap-widget-derived`; không ghi đè `client/ios`.
- File app: `/private/tmp/studysnap-widget-derived/Build/Products/Release-iphonesimulator/StudySnap.app`.
- Đã cài thành công lên iPhone 17 Pro Simulator (iOS 26.3), giữ dữ liệu app
  hiện có. Chưa mở app/test giao diện theo yêu cầu người dùng.
- Bằng chứng gần nhất toàn repository (31/10/2026): typecheck, 53 test client, 33 test server và diff check đạt; widget vẫn cần UAT hiển thị riêng.
- Bản Release chứa JS bundle, không cần chạy Metro để test widget.

Mở StudySnap một lần để app ghi timeline, về Home Screen → sửa màn hình → thêm
widget → tìm StudySnap → chọn Small/Medium. Kiểm tra nhấn widget mở Chụp khi
chưa có ảnh, mở Ôn tập khi có dữ liệu. Tiếp tục theo kịch bản nghiệm thu ở trên.
Đây là bản Simulator, không phải IPA có signing để cài lên iPhone thật.

## Sửa widget đen trên Simulator

Log runtime xác nhận `client is not entitled` khi extension truy cập App Group;
WidgetKit nhận timeline rỗng. Build trước dùng `CODE_SIGNING_ALLOWED=NO`, thiếu
entitlement runtime dù cấu hình prebuild và bundle đều tồn tại.

Đã rebuild với `CODE_SIGNING_ALLOWED=YES CODE_SIGN_IDENTITY=-` cho Simulator,
cài lại và xác nhận shared container `group.app.studysnap.mobile` được cấp.
Không cần Apple Developer team để ký ad-hoc bản Simulator này.

Trước khi cài bản mới, bắt buộc kiểm tra:

```sh
python3 scripts/verify-widget-app.py /path/to/StudySnap.app
```

Script kiểm tra chữ ký, App Group trong app/extension và widget JS bundle.
Với Simulator, Xcode nhúng entitlement vào Mach-O `__TEXT,__entitlements`;
không chỉ kiểm tra plist source hoặc output codesign entitlements trống.
Script hiện hỗ trợ binary Simulator 64-bit thin, như bản arm64 đang bàn giao.

Sau khi cập nhật bản sửa, mở StudySnap một lần để ghi timeline vào shared
container mới. Nếu Home Screen còn giữ snapshot đen cũ, gỡ widget rồi thêm lại.
Đã xác minh packaging/container bằng CLI; hiển thị UI sau sửa vẫn để người dùng test.
