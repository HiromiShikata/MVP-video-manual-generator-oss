#!/usr/bin/env bash
# Fills the disposable local D1 and R2 of a local worker with the skill map sample company.
# Only `--local` commands run, against the persist directory given as the only argument, which
# must already hold the migrated local D1 (start-local-worker.sh does that). Nothing remote is touched.
set -euo pipefail
state_dir="${1:-}"
if [ -z "$state_dir" ] || [ ! -d "$state_dir" ]; then
	echo "refusing: the local persist directory must be given and exist" >&2
	exit 1
fi
cd "$(dirname "$0")/../.."
bucket="mvp-vmg-v2-staging-recordings"
output_dir="$(mktemp -d)"
cleanup() { rm -rf "$output_dir"; }
trap cleanup EXIT

pnpm exec tsx scripts/e2e/seed-local-skill-map-sample.ts "$output_dir"
pnpm exec wrangler d1 execute DB --local --env staging --persist-to "$state_dir" --file "$output_dir/seed.sql" >/dev/null

# The local R2 emulator answers HTTP 500 now and then under parallel puts, so each put retries.
put_object() {
	local attempt=1
	until pnpm exec wrangler r2 object put "$bucket/$1" --local --env staging --persist-to "$state_dir" --file "$2" >/dev/null; do
		if [ "$attempt" -ge 3 ]; then
			echo "refusing: the R2 put of $1 failed $attempt times" >&2
			return 1
		fi
		attempt=$((attempt + 1))
		sleep 2
	done
}
export -f put_object
export bucket state_dir
while IFS=$'\t' read -r key file; do
	printf '%s\0%s\0' "$key" "$file"
done < "$output_dir/manifest.tsv" | xargs -0 -n 2 -P 2 bash -c 'put_object "$0" "$1"'
echo "skill map sample loaded into $state_dir"
