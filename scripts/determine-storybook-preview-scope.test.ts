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

const scriptPath = fileURLToPath(
	new URL("./determine-storybook-preview-scope.sh", import.meta.url),
);
const temporaryRepositories: string[] = [];

function childEnvironment(): NodeJS.ProcessEnv {
	const environment = { ...process.env };
	for (const key of Object.keys(environment)) {
		if (key.startsWith("GIT_")) delete environment[key];
	}
	return environment;
}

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
	repositoryPath: string;
	baseSha: string;
	headSha: string;
} {
	const repositoryPath = mkdtempSync(
		path.join(tmpdir(), "determine-storybook-preview-scope-"),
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
		return { repositoryPath, baseSha, headSha: baseSha };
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
		repositoryPath,
		baseSha,
		headSha: runGit(repositoryPath, "rev-parse", "HEAD"),
	};
}

function determineScope(changedFiles: string[]): string {
	const repository = createRepository(changedFiles);
	return execFileSync("bash", [scriptPath, repository.baseSha, repository.headSha], {
		cwd: repository.repositoryPath,
		encoding: "utf8",
		env: childEnvironment(),
	});
}

function createAdvancedBaseRepository(): {
	repositoryPath: string;
	baseSha: string;
	headSha: string;
} {
	const repositoryPath = mkdtempSync(
		path.join(tmpdir(), "determine-storybook-preview-scope-advanced-base-"),
	);
	temporaryRepositories.push(repositoryPath);
	runGit(repositoryPath, "init", "--quiet");
	runGit(repositoryPath, "config", "user.name", "Test Author");
	runGit(repositoryPath, "config", "user.email", "test@example.com");
	writeRepositoryFile(repositoryPath, ".test-seed", "base\n");
	runGit(repositoryPath, "add", "--all");
	runGit(repositoryPath, "commit", "--quiet", "-m", "fork point");
	runGit(repositoryPath, "branch", "main");
	writeRepositoryFile(repositoryPath, "src/feature.ts", "feature\n");
	runGit(repositoryPath, "add", "--all");
	runGit(repositoryPath, "commit", "--quiet", "-m", "pull request change");
	const headSha = runGit(repositoryPath, "rev-parse", "HEAD");
	runGit(repositoryPath, "checkout", "--quiet", "main");
	writeRepositoryFile(repositoryPath, "README.md", "advanced base\n");
	runGit(repositoryPath, "add", "--all");
	runGit(repositoryPath, "commit", "--quiet", "-m", "base branch advance");
	const baseSha = runGit(repositoryPath, "rev-parse", "HEAD");
	runGit(repositoryPath, "checkout", "--quiet", headSha);
	return { repositoryPath, baseSha, headSha };
}

afterEach(() => {
	for (const repositoryPath of temporaryRepositories.splice(0)) {
		rmSync(repositoryPath, { recursive: true, force: true });
	}
});

const storybookPaths = [
	".storybook/main.ts",
	"src/app.tsx",
	"scripts/storybook/prepare.ts",
	"package.json",
	"pnpm-lock.yaml",
	"components.json",
	"tailwind.config.ts",
	"postcss.config.cjs",
	"tsconfig.json",
	"vite.config.ts",
	".github/workflows/ci.yml",
	".github/actions/deploy-storybook-preview/action.yml",
	"scripts/determine-storybook-preview-scope.sh",
];

describe("determine-storybook-preview-scope.sh", () => {
	const previewScopePaths = storybookPaths;

	it.each(previewScopePaths)("selects previews for %s", (filePath) => {
		const expected = `storybook=${storybookPaths.includes(filePath)}\n`;
		expect(determineScope([filePath])).toBe(expected);
	});

	it("selects Storybook for a source path", () => {
		expect(determineScope(["src/shared.ts"])).toBe("storybook=true\n");
	});

	it.each([
		"README.md",
		"docs/a.md",
		"e2e/tests/manual.spec.ts",
		"docs/package.json",
		"src-not-a-directory/file.ts",
	])("skips Storybook for %s", (filePath) => {
		expect(determineScope([filePath])).toBe(
			"storybook=false\n",
		);
	});

	it("counts a rename away from a matching path", () => {
		const repository = createRepository(["src/old.ts"]);
		const oldPath = path.join(repository.repositoryPath, "src/old.ts");
		const newPath = path.join(repository.repositoryPath, "docs/renamed.txt");
		mkdirSync(path.dirname(newPath), { recursive: true });
		rmSync(oldPath);
		writeFileSync(newPath, "changed\n");
		runGit(repository.repositoryPath, "add", "--all");
		runGit(repository.repositoryPath, "commit", "--quiet", "-m", "rename");
		expect(
			execFileSync("bash", [
				scriptPath,
				repository.baseSha,
				runGit(repository.repositoryPath, "rev-parse", "HEAD"),
			], {
				cwd: repository.repositoryPath,
				encoding: "utf8",
				env: childEnvironment(),
			}),
		).toBe("storybook=true\n");
	});

	it("counts deletion of a matching path", () => {
		const repository = createRepository([".storybook/main.ts"]);
		rmSync(path.join(repository.repositoryPath, ".storybook/main.ts"));
		runGit(repository.repositoryPath, "add", "--all");
		runGit(repository.repositoryPath, "commit", "--quiet", "-m", "delete");
		expect(
			execFileSync("bash", [
				scriptPath,
				repository.baseSha,
				runGit(repository.repositoryPath, "rev-parse", "HEAD"),
			], {
				cwd: repository.repositoryPath,
				encoding: "utf8",
				env: childEnvironment(),
			}),
		).toBe("storybook=true\n");
	});

	it("uses only the pull request changes when the base branch advanced", () => {
		const repository = createAdvancedBaseRepository();
		expect(
			execFileSync("bash", [scriptPath, repository.baseSha, repository.headSha], {
				cwd: repository.repositoryPath,
				encoding: "utf8",
				env: childEnvironment(),
			}),
		).toBe("storybook=true\n");
	});

	it.each([
		[[]],
		[["HEAD"]],
		[["HEAD", "extra"]],
	])("rejects invalid argument count %j", (arguments_) => {
		const repository = createRepository([]);
		const result = spawnSync("bash", [scriptPath, ...arguments_], {
			cwd: repository.repositoryPath,
			encoding: "utf8",
			env: childEnvironment(),
		});
		expect(result.status).not.toBe(0);
		expect(result.stderr).toMatch(/base|head|argument|usage/i);
	});

	it("fails closed when git cannot compute the diff", () => {
		const repository = createRepository([]);
		const result = spawnSync("bash", [scriptPath, "0".repeat(40), repository.headSha], {
			cwd: repository.repositoryPath,
			encoding: "utf8",
			env: childEnvironment(),
		});
		expect(result.status).not.toBe(0);
		expect(result.stdout).toBe("");
		expect(result.stderr).not.toBe("");
	});
});
