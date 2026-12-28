import { execFileSync, spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const scriptUrl = new URL(
	"./determine-code-change-scope.sh",
	import.meta.url.startsWith("file:")
		? import.meta.url
		: `file://${import.meta.url}`,
);
const scriptPath = fileURLToPath(scriptUrl);

const distributedPaths = [
	".github/workflows/umino-project.yml",
	".github/workflows/pull-request-title-recheck.yml",
	".github/workflows/configs/commitlint.config.cjs",
	"scripts/reject-bare-issue-number-references.sh",
	"scripts/check-pull-request-linked-issues-runner.sh",
	"scripts/ensure-repositories-management-scripts-typescript.sh",
	"scripts/project-board-selection.sh",
	"scripts/pull-request-check-gate.sh",
	"scripts/check-dont-merge-marker.sh",
	"scripts/pull-request-commit-lint.sh",
	"scripts/pull-request-gitleaks.sh",
	"scripts/pull-request-title-check.sh",
	"scripts/pull-request-title-recheck.sh",
	"scripts/add-url-item-to-project-board.sh",
	".github/workflows/api-created_issue_pr.yml",
	".github/workflows/ci-failure-issue-creator.yml",
	"scripts/ci-fetch-check-run-details.sh",
	"scripts/ci-failure-default-branch-upsert-issue.sh",
	".github/CODEOWNERS",
	".github/copilot-instructions.md",
	".github/instructions/code-review.instructions.md",
	"renovate.json",
	".gitleaks.toml",
	".prettierignore",
];

const temporaryRepositories: string[] = [];

function childEnvironment(): NodeJS.ProcessEnv {
	const environment = { ...process.env };
	for (const key of Object.keys(environment)) {
		if (key.startsWith("GIT_")) {
			delete environment[key];
		}
	}
	return environment;
}

afterEach(() => {
	for (const repositoryPath of temporaryRepositories.splice(0)) {
		rmSync(repositoryPath, { recursive: true, force: true });
	}
});

function runGit(repositoryPath: string, ...arguments_: string[]): string {
	return execFileSync("git", arguments_, {
		cwd: repositoryPath,
		encoding: "utf8",
		env: childEnvironment(),
	}).trim();
}

function writeRepositoryFile(
	repositoryPath: string,
	filePath: string,
	content: string,
): void {
	const absoluteFilePath = path.join(repositoryPath, filePath);
	mkdirSync(path.dirname(absoluteFilePath), { recursive: true });
	writeFileSync(absoluteFilePath, content);
}

function createRepository(changedFiles: string[]): {
	headSha: string;
	repositoryPath: string;
	baseSha: string;
} {
	const repositoryPath = mkdtempSync(
		path.join(tmpdir(), "determine-code-change-scope-"),
	);
	temporaryRepositories.push(repositoryPath);
	runGit(repositoryPath, "init", "--quiet");
	runGit(repositoryPath, "config", "user.name", "Test Author");
	runGit(repositoryPath, "config", "user.email", "test@example.com");

	writeRepositoryFile(repositoryPath, ".test-seed", "base\n");
	for (const filePath of changedFiles) {
		writeRepositoryFile(repositoryPath, filePath, "base\n");
	}
	runGit(repositoryPath, "add", "--all");
	runGit(repositoryPath, "commit", "--quiet", "-m", "base");
	const baseSha = runGit(repositoryPath, "rev-parse", "HEAD");

	if (changedFiles.length === 0) {
		return { headSha: baseSha, repositoryPath, baseSha };
	}

	for (const filePath of changedFiles) {
		const absoluteFilePath = path.join(repositoryPath, filePath);
		writeFileSync(
			absoluteFilePath,
			`${readFileSync(absoluteFilePath, "utf8")}changed\n`,
		);
	}
	runGit(repositoryPath, "add", "--all");
	runGit(repositoryPath, "commit", "--quiet", "-m", "change");

	return {
		headSha: runGit(repositoryPath, "rev-parse", "HEAD"),
		repositoryPath,
		baseSha,
	};
}

function determineCodeChangeScope(
	changedFiles: string[],
	headEqualsBase = false,
): string {
	const repository = createRepository(changedFiles);
	const headSha = headEqualsBase ? repository.baseSha : repository.headSha;
	return execFileSync("bash", [scriptPath, repository.baseSha, headSha], {
		cwd: repository.repositoryPath,
		encoding: "utf8",
		env: childEnvironment(),
	});
}

describe("determine-code-change-scope.sh", () => {
	it("classifies a changed distributed file as non-code", () => {
		expect(determineCodeChangeScope(["renovate.json"])).toBe("code=false\n");
	});

	it.each(distributedPaths)(
		"classifies distributed path %s as non-code",
		(filePath) => {
			expect(determineCodeChangeScope([filePath])).toBe("code=false\n");
		},
	);

	it("classifies a file under docs as non-code", () => {
		expect(determineCodeChangeScope(["docs/operations/guide.txt"])).toBe(
			"code=false\n",
		);
	});

	it("classifies root and nested markdown files as non-code", () => {
		expect(determineCodeChangeScope(["README.md", "src/notes.md"])).toBe(
			"code=false\n",
		);
	});

	it("classifies a source file as code", () => {
		expect(determineCodeChangeScope(["src/worker/index.ts"])).toBe(
			"code=true\n",
		);
	});

	it("classifies the CI workflow as code", () => {
		expect(determineCodeChangeScope([".github/workflows/ci.yml"])).toBe(
			"code=true\n",
		);
	});

	it("classifies a non-distributed script as code", () => {
		expect(determineCodeChangeScope(["scripts/contract-health.mjs"])).toBe(
			"code=true\n",
		);
	});

	it("classifies a mix of distributed and source files as code", () => {
		expect(
			determineCodeChangeScope(["renovate.json", "src/worker/index.ts"]),
		).toBe("code=true\n");
	});

	it("classifies docs and markdown files only as non-code", () => {
		expect(
			determineCodeChangeScope(["docs/operations/guide.txt", "README.md"]),
		).toBe("code=false\n");
	});

	it("classifies an unchanged commit range as non-code", () => {
		expect(determineCodeChangeScope([], true)).toBe("code=false\n");
	});

	it("fails closed when the diff cannot be computed", () => {
		const repository = createRepository([]);
		const result = spawnSync(
			"bash",
			[scriptPath, "0".repeat(40), repository.headSha],
			{
				cwd: repository.repositoryPath,
				encoding: "utf8",
				env: childEnvironment(),
			},
		);

		expect(result.status).not.toBe(0);
		expect(result.stdout).not.toContain("code=");
	});
});
