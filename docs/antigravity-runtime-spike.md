# Spike: Antigravity CLI (`agy`) làm tutor runtime

Ngày: 2026-11-13. Phiên bản thử: `agy` 1.0.13 (Mach-O arm64, Go, binary tĩnh). Kết luận: **KHÔNG PASS**, không viết adapter, không tạo `server/src/ai/agy-cli/`.

## Đã thử

- `agy --help`, `agy help plugin`, `agy install --help`, `agy plugin list` ("No imported plugins"), `agy changelog`.
- Liệt kê `~/.gemini/{antigravity-cli,antigravity,config}` và `~/.antigravity`; đọc `settings.json` (chỉ có theme, model, trustedWorkspaces).
- `strings`/quét binary để tìm tên env, cờ, định dạng cấu hình MCP.
- 1 lần chạy thật: `agy -p "Reply with exactly the word PONG..." --log-file <tmp>` trong thư mục rỗng. Tổng cộng 1/4 lần được dùng.

## 1. MCP — chưa chứng minh được, không đạt điều kiện (a)

- Cấu hình MCP chỉ thấy ở **`~/.gemini/config/mcp_config.json`** (file rỗng, 0 byte; `~/.gemini/antigravity/mcp_config.json` là symlink tới nó). Binary có các khóa `serverUrl`, `headers`, `transport`, `oauth`, `eager`, `disabledTools` và lỗi `invalid mcp_config.json` => có hỗ trợ HTTP + header (bearer) về lý thuyết.
- Không có cờ CLI nào để khai báo MCP theo từng lần gọi (không `--mcp-config`, không `--settings` ở 1.0.13). Không thấy đường dẫn mcp_config theo workspace/project. Plugin (`agy plugin install|import`) là cách khác nhưng cần marketplace/nguồn plugin, chưa kiểm chứng.
- Không thử đăng ký bridge thật: cách duy nhất tìm được là sửa file toàn cục của user (bị cấm). Có thể thay bằng đổi `HOME` trong container, nhưng chưa xác minh `agy` tôn trọng `$HOME` (đường dẫn `~/.gemini` có vẻ suy ra từ home).
- Chưa biết tool call có thể chặn nhiều phút hay không (print-timeout mặc định 5m, chỉnh được bằng `--print-timeout`).

## 2. Đầu ra máy đọc được — FAIL (điều kiện b)

- Print mode chỉ in **văn bản thuần** của câu trả lời cuối ("PONG"). Không có `--output-format`, `--json`, stream-json trong 1.0.13.
- Stdout không chứa conversation id; id chỉ lộ qua file `~/.gemini/antigravity-cli/conversations/<uuid>.db` mới xuất hiện và dòng trong `--log-file` (log glog, định dạng không ổn định). Muốn dùng `--conversation <id>` phải quét thư mục/log => dễ lỗi khi chạy song song.
- Không có token usage, không có sự kiện tool call có cấu trúc trong stdout. Changelog hiển thị `--json-schema` và `--settings` ở bản mới hơn (1.5.x) nhưng bản cài là 1.0.13 và không có trong `--help`; `agy acp` (agent client protocol) cũng chỉ ở changelog, chưa kiểm chứng.

## 3. Linux headless — chưa đạt (điều kiện c)

- Cài đặt: chỉ thấy binary native (`agy install` chỉ cấu hình PATH/alias; `agy update` tự cập nhật). Không có gói npm trong những gì đã kiểm tra; chưa xác minh có tarball Linux công khai.
- Xác thực: luồng đăng nhập mở trình duyệt ("Your browser should open automatically") với callback localhost; token lưu keyring, có fallback sang file (`Failed to load token from keyring, falling back to file`). Có `GOOGLE_APPLICATION_CREDENTIALS` và chuỗi `device_code` trong binary nhưng không thấy cờ/ENV API key hay device flow được tài liệu hoá ở 1.0.13. Changelog 1.5.8 nhắc `GEMINI_API_KEY` và `AGY_ADC_AUTH` => hướng khả thi nếu nâng bản.
- Lưu ý lạ: lần chạy thật vẫn trả "PONG" dù log ghi "You are not logged into Antigravity" (nhiều lỗi token source); chưa giải thích được, không đăng nhập/đăng xuất theo quy tắc spike.

## Cần thay đổi ở `agy` để dùng được

1. Cờ hoặc env khai báo MCP theo lần gọi (hoặc tôn trọng `HOME`/thư mục config được ghi tài liệu), hỗ trợ header Authorization.
2. Đầu ra JSON/stream cho print mode: tool call, conversation id, usage (giống `--output-format stream-json` của Claude hoặc `codex exec --json`).
3. Xác thực headless: `GEMINI_API_KEY` hoặc device-code, và bản Linux tải trực tiếp được trong Dockerfile.

## Bước tiếp theo đề xuất

Thử lại với `agy` >= 1.5.8: kiểm tra `--json-schema`, `--settings`, `agy acp`, `GEMINI_API_KEY`; khi đó test MCP bằng `HOME` tạm trong container.
