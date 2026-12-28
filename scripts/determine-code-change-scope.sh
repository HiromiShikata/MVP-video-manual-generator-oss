#!/usr/bin/env bash
set -euo pipefail

base_sha=${1:?base sha is required}
head_sha=${2:?head sha is required}

distributed_paths=$(cat <<'PATHS'
.github/workflows/umino-project.yml
.github/workflows/pull-request-title-recheck.yml
.github/workflows/configs/commitlint.config.cjs
scripts/reject-bare-issue-number-references.sh
scripts/check-pull-request-linked-issues-runner.sh
scripts/ensure-repositories-management-scripts-typescript.sh
scripts/project-board-selection.sh
scripts/pull-request-check-gate.sh
scripts/check-dont-merge-marker.sh
scripts/pull-request-commit-lint.sh
scripts/pull-request-gitleaks.sh
scripts/pull-request-title-check.sh
scripts/pull-request-title-recheck.sh
scripts/add-url-item-to-project-board.sh
.github/workflows/api-created_issue_pr.yml
.github/workflows/ci-failure-issue-creator.yml
scripts/ci-fetch-check-run-details.sh
scripts/ci-failure-default-branch-upsert-issue.sh
.github/CODEOWNERS
.github/copilot-instructions.md
.github/instructions/code-review.instructions.md
renovate.json
.gitleaks.toml
.prettierignore
PATHS
)

changed_files=$(git diff --name-only --no-renames "$base_sha" "$head_sha")

while IFS= read -r changed_file; do
	[[ -z "$changed_file" ]] && continue
	[[ "$changed_file" == *.md || "$changed_file" == docs/* ]] && continue
	if grep -Fxq "$changed_file" <<<"$distributed_paths"; then
		continue
	fi
	printf 'code=true\n'
	exit 0
done <<<"$changed_files"

printf 'code=false\n'
