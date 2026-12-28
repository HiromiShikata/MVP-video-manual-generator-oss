#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 ]]; then
	printf 'usage: %s <base_sha> <head_sha>\n' "$0" >&2
	exit 2
fi

base_sha=$1
head_sha=$2
changed_paths=$(git diff --name-only --no-renames "$base_sha...$head_sha")

while IFS= read -r changed_path; do
	case "$changed_path" in
		.storybook/*|src/*|scripts/storybook/*|package.json|pnpm-lock.yaml|components.json|tailwind.config.ts|postcss.config.cjs|tsconfig.json|vite.config.ts|.github/workflows/ci.yml|.github/actions/deploy-storybook-preview/*|scripts/determine-storybook-preview-scope.sh)
			printf 'storybook=true\n'
			exit 0
			;;
	esac
done <<< "$changed_paths"

printf 'storybook=false\n'
