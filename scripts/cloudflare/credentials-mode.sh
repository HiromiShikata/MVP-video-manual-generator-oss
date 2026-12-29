#!/usr/bin/env bash
set -euo pipefail

# Decides whether a workflow step deploys to Cloudflare or skips.
# Usage: credentials-mode.sh <github-output-file>
# Reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID from the environment.
#   both set          -> writes mode=deploy to the output file, exit 0
#   both absent/empty -> writes mode=skip to the output file, prints a notice, exit 0
#   exactly one set   -> exits 1 without writing a mode

if [[ $# -ne 1 ]]; then
	printf 'usage: %s <github-output-file>\n' "$0" >&2
	exit 2
fi

output_file=$1
api_token_set=false
account_id_set=false
if [[ -n "${CLOUDFLARE_API_TOKEN:-}" ]]; then
	api_token_set=true
fi
if [[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ]]; then
	account_id_set=true
fi

if [[ "$api_token_set" == true && "$account_id_set" == true ]]; then
	printf 'mode=deploy\n' >> "$output_file"
	exit 0
fi

if [[ "$api_token_set" == false && "$account_id_set" == false ]]; then
	printf 'mode=skip\n' >> "$output_file"
	printf '::notice::Cloudflare deployment skipped because the CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID repository secrets are not set.\n'
	exit 0
fi

printf 'CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID repository secrets are required; only one of them is set.\n' >&2
exit 1
