#!/usr/bin/env bash
# Usage: deploy/deploy.sh root@host [vextr-node] [vextr-node2]
# Builds one bundle, installs it for each named service and rolls back if it does not come up.
set -euo pipefail

host=${1:?"usage: deploy.sh root@host [service...]"}
shift
services=("${@:-vextr-node}")

cd "$(dirname "$0")/.."
bun run build

for service in "${services[@]}"; do
  [[ -f deploy/$service.service ]] || { echo "Unknown service: $service" >&2; exit 1; }
  # shellcheck disable=SC2029  # $service is meant to expand here, it was checked above
  ssh "$host" "mkdir -p /opt/$service"
  rsync -az dist/server.js "$host:/opt/$service/server.js.new"
  rsync -az "deploy/$service.service" "$host:/etc/systemd/system/$service.service"
  ssh "$host" bash -s -- "$service" <<'REMOTE'
set -euo pipefail
service=$1
cd "/opt/$service"
port=$(sed -n 's/^Environment=.*PORT=\([0-9]*\).*/\1/p' "/etc/systemd/system/$service.service")

healthy() {
  for _ in $(seq 20); do
    sleep 0.5
    curl -fsS -o /dev/null "http://127.0.0.1:$port/health" 2>/dev/null && return
  done
  return 1
}

if [[ -f server.js ]]; then cp -f server.js server.js.old; fi
mv server.js.new server.js
systemctl daemon-reload
systemctl enable --quiet "$service"
systemctl restart "$service"
if healthy; then
  echo "$service is up"
  exit 0
fi

echo "$service did not come up:" >&2
journalctl -u "$service" -n 20 --no-pager >&2
if [[ -f server.js.old ]]; then
  mv server.js.old server.js
  systemctl restart "$service"
  if healthy; then echo "Rolled back to the previous version" >&2; fi
fi
exit 1
REMOTE
done
