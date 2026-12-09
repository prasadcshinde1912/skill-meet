#!/usr/bin/env bash
#
# Start the Next.js dev server over HTTPS so a phone on the same network can
# use getUserMedia (camera/microphone). Browsers only expose media devices in a
# secure context: HTTPS or localhost.
#
# One-time laptop setup:
#   sudo apt install mkcert libnss3-tools
#   mkcert -install           # trust the local CA on this laptop
#
# Then:
#   npm run dev:https
#
# The certificate covers localhost, 127.0.0.1, ::1 and the current LAN IPv4
# address. If DHCP gives the laptop a new address, run the command again and
# the certificate is regenerated automatically.
#
# Generated files live in ./certificates, which is ignored by Git. The public
# CA certificate (rootCA.pem / rootCA.crt) is safe to copy to the phone. The
# matching CA private key stays in "$(mkcert -CAROOT)/rootCA-key.pem" and must
# never be copied or committed.

set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

CERT_DIR="${CERT_DIR:-certificates}"
CERT_FILE="$CERT_DIR/localhost.pem"
KEY_FILE="$CERT_DIR/localhost-key.pem"
PORT="${PORT:-3000}"

# Resolve mkcert: package-manager install first, then the copy Next.js
# downloads for `next dev --experimental-https`.
MKCERT="${MKCERT:-}"
if [ -z "$MKCERT" ]; then
  if command -v mkcert >/dev/null 2>&1; then
    MKCERT="$(command -v mkcert)"
  else
    for candidate in "$HOME"/.cache/mkcert/mkcert-*-linux-*; do
      if [ -x "$candidate" ]; then MKCERT="$candidate"; fi
    done
  fi
fi

if [ -z "$MKCERT" ] || [ ! -x "$MKCERT" ]; then
  echo "mkcert is required. Install it with:" >&2
  echo "  sudo apt install mkcert libnss3-tools" >&2
  exit 1
fi

# The address used for outbound traffic is the one the phone can reach on the
# same hotspot/LAN. Override with LAN_IP=... if the machine has several.
LAN_IP="${LAN_IP:-}"
if [ -z "$LAN_IP" ]; then
  LAN_IP="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit }}')"
fi
if [ -z "$LAN_IP" ]; then
  LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
fi
if [ -z "$LAN_IP" ]; then
  echo "Could not detect a LAN IPv4 address. Set LAN_IP=... and retry." >&2
  exit 1
fi

mkdir -p "$CERT_DIR"

# Reuse the certificate only when it covers localhost and the current address.
needs_cert=1
if [ -f "$CERT_FILE" ] && [ -f "$KEY_FILE" ] &&
  openssl x509 -in "$CERT_FILE" -noout -checkhost localhost >/dev/null 2>&1 &&
  openssl x509 -in "$CERT_FILE" -noout -checkip "$LAN_IP" >/dev/null 2>&1; then
  needs_cert=0
fi

if [ "$needs_cert" -eq 1 ]; then
  echo "Generating a local HTTPS certificate for localhost, 127.0.0.1, ::1 and $LAN_IP..."
  "$MKCERT" \
    -key-file "$KEY_FILE" \
    -cert-file "$CERT_FILE" \
    localhost 127.0.0.1 ::1 "$LAN_IP"
fi

# Export the public CA certificate for Android. Android's certificate
# installer accepts the DER form most reliably, so provide both.
CA_ROOT="$("$MKCERT" -CAROOT)"
cp -f "$CA_ROOT/rootCA.pem" "$CERT_DIR/rootCA.pem"
openssl x509 -in "$CA_ROOT/rootCA.pem" -outform DER -out "$CERT_DIR/rootCA.crt"

chmod 600 "$KEY_FILE"
chmod 644 "$CERT_FILE" "$CERT_DIR/rootCA.pem" "$CERT_DIR/rootCA.crt"

if ! ls /usr/local/share/ca-certificates/mkcert_*.crt >/dev/null 2>&1; then
  echo
  echo "Note: this laptop does not appear to trust the mkcert CA yet."
  echo "Run once (it asks for your sudo password): mkcert -install"
fi

echo
echo "HTTPS server: https://$LAN_IP:$PORT"
echo "On the laptop: https://localhost:$PORT"
echo "Android CA:    $PROJECT_ROOT/$CERT_DIR/rootCA.crt"
echo

exec "$PROJECT_ROOT/node_modules/.bin/next" dev \
  --experimental-https \
  --experimental-https-key "$KEY_FILE" \
  --experimental-https-cert "$CERT_FILE" \
  -H 0.0.0.0 \
  -p "$PORT"
