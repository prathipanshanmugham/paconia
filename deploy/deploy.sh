#!/usr/bin/env bash
# Pull the latest code, back up, rebuild, upgrade the database and restart. Run from /opt/paconia:  ./deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "No .env file here. Run deploy/bootstrap.sh first."; exit 1; }
export APP_PORT="$(grep -E '^APP_PORT=' .env | cut -d'"' -f2)"; export APP_PORT="${APP_PORT:-3000}"
export POSTGRES_PASSWORD="$(grep -E '^DATABASE_URL=' .env | sed -E 's|.*://[^:]+:([^@]+)@.*|\1|')"
if [ -d .git ]; then git pull --ff-only; fi
docker compose up -d db
if [ "${SKIP_BACKUP:-0}" != 1 ]; then
  ./deploy/backup.sh || { echo "The backup failed, so nothing was changed. To update without one: SKIP_BACKUP=1 ./deploy/deploy.sh"; exit 1; }
fi
docker compose build web tools
docker compose run --rm tools npx prisma migrate deploy
docker compose up -d web
for _ in $(seq 1 30); do
  if docker compose exec -T web wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1; then echo "Paconia is updated and running."; exit 0; fi
  sleep 2
done
echo "The app has not answered yet. Look at: docker compose logs --tail 60 web"; exit 1
