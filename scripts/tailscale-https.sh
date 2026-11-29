#!/usr/bin/env bash
# Đưa API StudySnap lên https://<máy>.<tailnet>.ts.net bằng `tailscale serve` (chứng chỉ HTTPS do Tailscale cấp).
# Chỉ máy trong tailnet của bạn truy cập được; đây không phải Funnel (không công khai ra internet).
#
#   scripts/tailscale-https.sh           bật, trỏ tới API ở cổng 3000 (Docker hoặc pnpm dev:server)
#   scripts/tailscale-https.sh 3001      bật, API ở cổng khác
#   scripts/tailscale-https.sh off       tắt
#
# Sau khi bật, đặt địa chỉ máy chủ trong app là https://<tên>.ts.net/v1 (ô "Máy chủ" ở màn đăng nhập),
# hoặc build IPA với EXPO_PUBLIC_API_BASE_URL như vậy: đổi Wi-Fi không cần build lại.
set -euo pipefail

if ! command -v tailscale >/dev/null 2>&1; then
  echo "Không tìm thấy lệnh tailscale. Cài Tailscale và đăng nhập trước." >&2
  exit 1
fi

if [[ "${1:-}" == "off" ]]; then
  tailscale serve --https=443 off
  echo "Đã tắt HTTPS qua Tailscale."
  exit 0
fi

port="${1:-3000}"
if ! [[ "$port" =~ ^[0-9]+$ ]]; then
  echo "Cổng không hợp lệ: $port" >&2
  exit 1
fi

name="$(tailscale status --json --peers=false | sed -n 's/.*"DNSName": "\([^"]*\)\.".*/\1/p' | head -1)"
if [[ -z "$name" ]]; then
  echo "Máy này chưa có tên MagicDNS. Bật MagicDNS và HTTPS Certificates trong trang quản trị Tailscale." >&2
  exit 1
fi

curl -fsS "http://localhost:${port}/v1/health/live" >/dev/null \
  || { echo "API chưa chạy ở http://localhost:${port}. Khởi động server trước." >&2; exit 1; }

tailscale serve --bg "http://localhost:${port}"

base="https://${name}/v1"
# The first HTTPS request may wait for the certificate to be issued.
if curl -fsS --max-time 60 "${base}/health/ready" >/dev/null; then
  echo "Sẵn sàng: ${base}"
else
  echo "Đã bật ${base} nhưng chưa gọi được health/ready. Kiểm tra HTTPS Certificates trong trang quản trị Tailscale." >&2
  exit 1
fi
