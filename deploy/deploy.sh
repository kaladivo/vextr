#!/usr/bin/env bash
# Usage: deploy/deploy.sh root@host service...
# A service is vextr-verifier, vextr-media, vextr-push or vextr-directory@<name>, for example vextr-directory@1.
# Builds each one, installs it and rolls back if it does not come up.
set -euo pipefail

if (($# < 2)); then
  sed -n '2,4s/^# //p' "$0" >&2
  exit 1
fi
host=$1
shift
cd "$(dirname "$0")/.."

for service in "$@"; do
  if [[ ! $service =~ ^vextr-(verifier|media|push|directory@[a-z0-9]+)$ ]]; then
    echo "Unknown service: $service" >&2
    exit 1
  fi
done

for service in "$@"; do
  source=${service#vextr-}
  source=services/${source%@*}
  # vextr-directory@1 lives in /opt/vextr-directory-1 and reads /etc/vextr/directory-1.env.
  name=${service/@/-}
  (cd "$source" && bun run build)
  # shellcheck disable=SC2029  # $name is meant to expand here, it was checked above
  ssh "$host" "mkdir -p /opt/$name"
  rsync -az "$source/dist/server.js" "$host:/opt/$name/server.js.new"
  rsync -az "$source/deploy/${service/@*/@}.service" "$host:/opt/$name/unit.new"
  ssh "$host" bash -s -- "$service" "$name" <<'REMOTE'
set -euo pipefail
service=$1
name=$2
# A directory gets its own copy of the template, so that rolling back one leaves the others alone.
unit=/etc/systemd/system/$service.service
settings=/etc/vextr/${name#vextr-}.env

stop() {
  echo "$1" >&2
  exit 1
}

[[ -f $settings ]] || stop "$settings is missing, see deploy/README.md"
domain=$(sed -n 's/^DOMAIN=//p' "$settings")
port=$(sed -n 's/^PORT=//p' "$settings")
[[ $domain =~ ^[a-z0-9.-]+$ ]] || stop "$settings needs one line DOMAIN=<domain>, without quotes or spaces"
[[ $port =~ ^[0-9]+$ ]] || stop "$settings needs one line PORT=<number>, without quotes or spaces"
[[ $(cat /etc/vextr/*.env | grep -cx "PORT=$port") == 1 ]] || stop "Two files in /etc/vextr have PORT=$port"

# Another service may hold the port, so the answer has to name our domain.
healthy() {
  for _ in $(seq 20); do
    sleep 0.5
    curl -fsS "http://127.0.0.1:$port/health" 2>/dev/null | grep -qF "\"domain\":\"$domain\"" && return
  done
  return 1
}

# If this fails, the health check notices. Ending here would skip the rollback.
restart() {
  systemctl daemon-reload
  systemctl enable --quiet "$service" || true
  systemctl restart "$service" || true
}

cd "/opt/$name"
rm -f server.js.old unit.old
if [[ -f server.js && -f $unit ]]; then
  cp server.js server.js.old
  cp "$unit" unit.old
fi
mv server.js.new server.js
mv unit.new "$unit"
restart
if healthy; then
  echo "$service is up"
  exit 0
fi

echo "$service did not come up:" >&2
journalctl -u "$service" -n 20 --no-pager >&2
if [[ -f server.js.old ]]; then
  mv server.js.old server.js
  mv unit.old "$unit"
  restart
  if healthy; then
    echo "Went back to the previous version, it is up" >&2
  else
    echo "Went back to the previous version. Check it with: systemctl status $service" >&2
  fi
fi
exit 1
REMOTE
done
