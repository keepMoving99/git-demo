#!/usr/bin/env bash
set -Eeuo pipefail

readonly PROJECT_DIR="/opt/task-app"
readonly LOCK_FILE="/run/lock/task-app-deploy.lock"
readonly EXPECTED_DB_VOLUME="task-stack_mysql_data"

if [[ "${EUID}" -ne 0 ]]; then
  echo "This deployment script must run as root." >&2
  exit 1
fi

exec 9>"${LOCK_FILE}"
if ! flock -n 9; then
  echo "Another production deployment is already running." >&2
  exit 1
fi

cd "${PROJECT_DIR}"

sync_master() {
  local repo_dir="$1"
  local branch
  local status

  branch="$(sudo -u ubuntu -H git -C "${repo_dir}" branch --show-current)"
  if [[ "${branch}" != "master" ]]; then
    echo "Refusing to deploy ${repo_dir}: expected branch master, found ${branch}." >&2
    exit 1
  fi

  status="$(sudo -u ubuntu -H git -C "${repo_dir}" status --porcelain)"
  if [[ -n "${status}" ]]; then
    echo "Refusing to overwrite local changes in ${repo_dir}." >&2
    exit 1
  fi

  sudo -u ubuntu -H git -C "${repo_dir}" pull --ff-only origin master
  printf '%s: %s\n' "${repo_dir}" "$(sudo -u ubuntu -H git -C "${repo_dir}" rev-parse HEAD)"
}

echo "Checking the existing database volume..."
docker volume inspect "${EXPECTED_DB_VOLUME}" >/dev/null

echo "Updating both master branches..."
sync_master "${PROJECT_DIR}/task-api"
sync_master "${PROJECT_DIR}/git-demo"

echo "Validating Compose configuration..."
docker compose --project-directory "${PROJECT_DIR}" -f "${PROJECT_DIR}/compose.yaml" config --quiet

echo "Creating a compressed MySQL backup..."
bash "${PROJECT_DIR}/git-demo/deploy/backup.sh"

echo "Building and starting the production stack..."
docker compose --project-directory "${PROJECT_DIR}" -f "${PROJECT_DIR}/compose.yaml" up --build -d

echo "Waiting for the frontend and API..."
for attempt in $(seq 1 45); do
  if curl --fail --silent --show-error "http://127.0.0.1:18080/" -o /dev/null 2>/dev/null; then
    if api_response="$(curl --fail --silent --show-error "http://127.0.0.1:18080/api/ping" 2>/dev/null)"; then
      printf 'Deployment is healthy. API response: %s\n' "${api_response}"
      exit 0
    fi
  fi
  sleep 2
done

echo "Deployment health check failed. Compose status follows:" >&2
docker compose --project-directory "${PROJECT_DIR}" -f "${PROJECT_DIR}/compose.yaml" ps >&2
exit 1
