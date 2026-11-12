#!/usr/bin/env bash
# One-shot StudySnap server setup.
#
#   scripts/setup-server.sh local        Docker stack for phones on the same LAN
#                                         (http://<LAN-IP>:3000/v1, seeded test accounts).
#   scripts/setup-server.sh production   Linux host with public DNS: Caddy TLS,
#                                         generated secrets, https://<API_DOMAIN>/v1.
#   scripts/setup-server.sh native       Only install LibreOffice + Poppler on this
#                                         machine for a worker run outside Docker.
#
# LibreOffice and Poppler are baked into server/Dockerfile, so both Docker modes
# get them on the first build; the image build fails if either is missing.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MODE="${1:-}"

say() { printf '\n==> %s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

ensure_docker() {
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then return; fi
  if [ "$(uname -s)" != "Linux" ]; then
    die "Docker with the compose plugin is required. Install Docker Desktop, then re-run."
  fi
  say "Docker is not installed."
  read -r -p "Install Docker Engine + compose plugin via https://get.docker.com? [y/N] " answer
  [ "${answer:-}" = "y" ] || [ "${answer:-}" = "Y" ] || die "Docker is required."
  curl -fsSL https://get.docker.com | sh
  if [ "$(id -u)" -ne 0 ]; then
    sudo usermod -aG docker "$USER" || true
    echo "Added $USER to the docker group; log out and back in if docker reports a permission error."
  fi
}

wait_until() {
  local label="$1"; shift
  for _ in $(seq 1 60); do
    if "$@" >/dev/null 2>&1; then echo "$label: ready"; return 0; fi
    sleep 5
  done
  die "$label did not become ready within 5 minutes. Check: docker compose logs"
}

lan_ip() {
  if [ "$(uname -s)" = "Darwin" ]; then
    ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true
  else
    ip route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}' | head -n 1
  fi
}

setup_local() {
  ensure_docker
  local host="${STUDYSNAP_LAN_HOST:-$(lan_ip)}"
  [ -n "$host" ] || die "Could not detect the LAN IP. Re-run with STUDYSNAP_LAN_HOST=<ip>."
  say "Building and starting the local stack (LAN host $host)"
  (cd "$ROOT" && STUDYSNAP_LAN_HOST="$host" docker compose --profile app up -d --build)
  wait_until "API" curl -fsS "http://127.0.0.1:3000/v1/health/ready"
  say "Seeding local test accounts"
  (cd "$ROOT" && docker compose exec -T api sh -c 'cd server && ./node_modules/.bin/tsx prisma/seed.ts') \
    || echo "Seed skipped (already seeded or tsx unavailable)."
  cat <<EOF

StudySnap local server is running.
  API (enter in the app: Settings → Dev mode):  http://$host:3000/v1
  Admin console (sign in as owner@studysnap.local): http://$host:3000/admin
  Status page:                                   http://$host:3000/status
  MinIO console:                                 http://$host:19001
  Test accounts: owner@studysnap.local / StudySnapDev123!
                 member@studysnap.local / StudySnapDev123!
EOF
}

setup_production() {
  [ "$(uname -s)" = "Linux" ] || echo "warning: production mode is intended for a Linux host."
  ensure_docker
  command -v openssl >/dev/null 2>&1 || die "openssl is required to generate secrets."
  local env_file="$ROOT/deploy/.env.production"
  if [ ! -f "$env_file" ]; then
    say "Creating $env_file"
    local api_domain media_domain admin_emails
    read -r -p "API domain (e.g. api.example.com): " api_domain
    read -r -p "Media domain (e.g. media.example.com): " media_domain
    read -r -p "Admin email(s), comma-separated: " admin_emails
    [ -n "$api_domain" ] && [ -n "$media_domain" ] && [ -n "$admin_emails" ] || die "All three values are required."
    umask 077
    cat >"$env_file" <<EOF
API_DOMAIN=$api_domain
MEDIA_DOMAIN=$media_domain
ADMIN_EMAILS=$admin_emails
CORS_ORIGINS=
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_ACCESS_SECRET=$(openssl rand -hex 32)
JWT_REFRESH_SECRET=$(openssl rand -hex 32)
MINIO_ROOT_USER=studysnap
MINIO_ROOT_PASSWORD=$(openssl rand -hex 24)
STATUS_PAGE_TOKEN=$(openssl rand -hex 16)
EOF
    echo "Secrets written to $env_file (mode 600). Back this file up; losing it locks you out of the data."
  else
    say "Using existing $env_file"
  fi
  local api_domain token
  api_domain="$(sed -n 's/^API_DOMAIN=//p' "$env_file")"
  token="$(sed -n 's/^STATUS_PAGE_TOKEN=//p' "$env_file")"

  say "Building images (includes LibreOffice + Poppler) and starting the stack"
  local compose=(docker compose --env-file "$env_file" -f "$ROOT/deploy/docker-compose.production.yml")
  "${compose[@]}" up -d --build
  wait_until "API (inside container)" "${compose[@]}" exec -T server node -e \
    "fetch('http://127.0.0.1:3000/v1/health/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
  if curl -fsS "https://$api_domain/v1/health/ready" >/dev/null 2>&1; then
    echo "Public HTTPS: ready"
  else
    echo "Public HTTPS not answering yet; check DNS for $api_domain and: ${compose[*]} logs caddy"
  fi
  cat <<EOF

StudySnap production server is running.
  API base URL (client EXPO_PUBLIC_API_BASE_URL): https://$api_domain/v1
  Admin console (sign in with an ADMIN_EMAILS account): https://$api_domain/admin
  Status page: https://$api_domain/status${token:+?token=$token}
EOF
}

case "$MODE" in
  local) setup_local ;;
  production) setup_production ;;
  native) sh "$ROOT/scripts/install-deck-tools.sh" ;;
  *) sed -n '2,13p' "$0"; exit 1 ;;
esac
