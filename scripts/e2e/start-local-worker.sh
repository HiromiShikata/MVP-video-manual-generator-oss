#!/usr/bin/env bash
# Runs the Worker on localhost against a disposable local D1 and R2 that a fresh temporary
# directory holds, seeded with the end-to-end login account. Production and staging remote
# resources are never touched. E2E_FEATURE_FLAGS becomes the FEATURE_FLAGS variable, including
# an empty value when flags are off.
set -euo pipefail
cd "$(dirname "$0")/../.."
state_dir="$(mktemp -d)"
worker_pid=""
stub_pid=""
cleanup() {
	terminate_tree "$worker_pid"
	terminate_tree "$stub_pid"
	rm -rf "$state_dir"
}
terminate_tree() {
	local pid="${1:-}"
	[ -n "$pid" ] || return 0
	for child in $(pgrep -P "$pid" 2>/dev/null || true); do terminate_tree "$child"; done
	kill "$pid" 2>/dev/null || true
}
trap 'cleanup; exit 143' TERM INT
trap cleanup EXIT

pnpm exec wrangler d1 migrations apply DB --local --env staging --persist-to "$state_dir"
seed_sql="$state_dir/seed-local-account.sql"
pnpm exec tsx scripts/e2e/seed-local-account.ts > "$seed_sql"
pnpm exec wrangler d1 execute DB --local --env staging --persist-to "$state_dir" --file "$seed_sql"
bash scripts/e2e/seed-local-manual-assets.sh "$state_dir"
if [ "${E2E_SAMPLE_DATA:-}" = "skill-map" ]; then
	bash scripts/e2e/seed-local-skill-map-sample.sh "$state_dir"
fi

node scripts/e2e/openai-stub.mjs &
stub_pid=$!
dev_args=(--env staging --ip 127.0.0.1 --port 8787 --persist-to "$state_dir" --live-reload=false --show-interactive-dev-session=false)
dev_args+=(--var "FEATURE_FLAGS:${E2E_FEATURE_FLAGS:-}")
dev_args+=(--var "OPENAI_BASE_URL:http://127.0.0.1:8797")
# A developer's local .dev.vars also applies to --env staging, so pin the development opt-out empty here.
dev_args+=(--var "RATE_LIMITS_DISABLED_FOR_DEVELOPMENT:")
pnpm exec wrangler dev "${dev_args[@]}" &
worker_pid=$!
wait "$worker_pid"
