#!/usr/bin/env sh
# Installs the deck-ingest tools (LibreOffice Impress + Poppler + fonts) for a
# worker that runs outside Docker. The Docker image already contains them.
# Supports Debian/Ubuntu (apt), Fedora/RHEL (dnf), Alpine (apk) and macOS (brew).
set -eu

SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then SUDO="sudo"; fi

if command -v apt-get >/dev/null 2>&1; then
  $SUDO apt-get update
  $SUDO apt-get install -y --no-install-recommends \
    libreoffice-core libreoffice-impress poppler-utils fonts-dejavu-core fonts-liberation
elif command -v dnf >/dev/null 2>&1; then
  $SUDO dnf install -y libreoffice-impress poppler-utils dejavu-sans-fonts liberation-sans-fonts
elif command -v apk >/dev/null 2>&1; then
  $SUDO apk add --no-cache libreoffice-impress poppler-utils font-dejavu font-liberation
elif command -v brew >/dev/null 2>&1; then
  brew install poppler
  brew list --cask libreoffice >/dev/null 2>&1 || brew install --cask libreoffice
  echo "macOS: set LIBREOFFICE_BIN=/Applications/LibreOffice.app/Contents/MacOS/soffice in server/.env"
else
  echo "Unsupported package manager. Install LibreOffice (Impress) and poppler-utils manually." >&2
  exit 1
fi

soffice_bin="${LIBREOFFICE_BIN:-soffice}"
if ! command -v "$soffice_bin" >/dev/null 2>&1 && [ -x /Applications/LibreOffice.app/Contents/MacOS/soffice ]; then
  soffice_bin=/Applications/LibreOffice.app/Contents/MacOS/soffice
fi

status=0
for bin in "$soffice_bin" pdfinfo pdftoppm pdftotext; do
  if command -v "$bin" >/dev/null 2>&1; then
    printf 'ok       %s\n' "$bin"
  else
    printf 'MISSING  %s\n' "$bin" >&2
    status=1
  fi
done
[ "$status" -eq 0 ] && "$soffice_bin" --version && pdfinfo -v 2>&1 | head -n 1
exit "$status"
