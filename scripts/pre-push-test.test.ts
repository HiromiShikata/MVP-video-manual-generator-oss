import { execFileSync, spawnSync } from "node:child_process";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type PrePushTestModule = typeof import("./pre-push-test.mjs");
const prePushTest = (await import("./pre-push-test.mjs")) as PrePushTestModule;

const scriptPath = fileURLToPath(new URL("./pre-push-test.mjs", import.meta.url));

const baseKeyInput = {
	treeSha: "tree-1",
	originMainSha: "origin-1",
	lockfileBytes: Buffer.from("lockfile-1"),
	nodeVersion: "v26.15.1",
};

describe("selectionKey", () => {
	it("changes only when a key input changes", () => {
		const baseKey = prePushTest.selectionKey(baseKeyInput);
		const cases = [
			{ name: "same inputs", change: {}, sameKey: true },
			{ name: "tree", change: { treeSha: "tree-2" }, sameKey: false },
			{ name: "origin main", change: { originMainSha: "origin-2" }, sameKey: false },
			{ name: "lockfile bytes", change: { lockfileBytes: Buffer.from("lockfile-2") }, sameKey: false },
			{ name: "node version", change: { nodeVersion: "v26.15.2" }, sameKey: false },
		];
		for (const testCase of cases) {
			const key = prePushTest.selectionKey({ ...baseKeyInput, ...testCase.change });
			expect(key === baseKey, testCase.name).toBe(testCase.sameKey);
		}
	});
});

describe("remainingUnits", () => {
	const a = { project: "node-setup", file: "scripts/a.test.ts" };
	const b = { project: "node-setup", file: "scripts/b.test.ts" };
	const jsdomA = { project: "jsdom", file: "scripts/a.test.ts" };
	const cases = [
		{ name: "nothing passed yet", selected: [a, b], passed: [], expected: [a, b] },
		{ name: "one passed", selected: [a, b], passed: [a], expected: [b] },
		{ name: "all passed", selected: [a, b], passed: [a, b], expected: [] },
		{ name: "same file in another project is a different unit", selected: [a, jsdomA], passed: [a], expected: [jsdomA] },
		{ name: "passed units outside the selection are ignored", selected: [a], passed: [b], expected: [a] },
	];
	it("returns the selected units with no record for this content", () => {
		for (const testCase of cases) {
			expect(prePushTest.remainingUnits(testCase.selected, testCase.passed), testCase.name).toEqual(testCase.expected);
		}
	});
});

describe("mergeUnits and parseSelection", () => {
	const root = "/repo";
	it("merges units by project and file in sorted order and parses the list output", () => {
		const a = { project: "node-setup", file: "scripts/a.test.ts" };
		const b = { project: "jsdom", file: "src/ui/b.test.tsx" };
		expect(prePushTest.mergeUnits([a], [b, a])).toEqual([b, a]);
		const listJson = JSON.stringify([
			{ file: "/repo/scripts/a.test.ts", projectName: "node-setup" },
			{ file: "/repo/src/ui/b.test.tsx", projectName: "jsdom" },
		]);
		expect(prePushTest.parseSelection(listJson, root)).toEqual([b, a]);
		expect(prePushTest.parseSelection("[]", root)).toEqual([]);
	});
});

describe("hasOutsideError", () => {
	const passedReport = { success: true, testResults: [{ name: "/repo/a.test.ts", status: "passed" }] };
	const failedReport = { success: false, testResults: [{ name: "/repo/a.test.ts", status: "failed" }] };
	const unhandledOutput = "\n Test Files  1 passed (1)\n      Tests  1 passed (1)\n     Errors  1 error\n";
	const cases = [
		{ name: "no report at all", exitCode: 1, report: null, output: "", expected: true },
		{ name: "clean pass", exitCode: 0, report: passedReport, output: "Tests  1 passed", expected: false },
		{ name: "unhandled error with every file passed", exitCode: 1, report: passedReport, output: unhandledOutput, expected: true },
		{ name: "non-zero exit with every file passed and no summary", exitCode: 1, report: passedReport, output: "", expected: true },
		{ name: "ordinary test failure", exitCode: 1, report: failedReport, output: "Tests  1 failed", expected: false },
		{ name: "unhandled error alongside a failing file", exitCode: 1, report: failedReport, output: unhandledOutput, expected: true },
		{ name: "Errors text inside a test log is not the summary line", exitCode: 0, report: passedReport, output: "console: Errors 3 items", expected: false },
	];
	it("reports an error outside the tests from the report, the exit code and the summary line", () => {
		for (const testCase of cases) {
			expect(prePushTest.hasOutsideError(testCase), testCase.name).toBe(testCase.expected);
		}
	});
});

describe("passedFileSet and recordableUnits", () => {
	const root = "/repo";
	const a = { project: "node-setup", file: "a.test.ts" };
	const b = { project: "node-setup", file: "b.test.ts" };
	const cases = [
		{
			name: "passed and failed files",
			results: [
				{ name: "/repo/a.test.ts", status: "passed" },
				{ name: "/repo/b.test.ts", status: "failed" },
			],
			expected: ["a.test.ts"],
		},
		{
			name: "a file with one failing result across projects is not passed",
			results: [
				{ name: "/repo/a.test.ts", status: "passed" },
				{ name: "/repo/a.test.ts", status: "failed" },
			],
			expected: [],
		},
		{ name: "no results", results: [], expected: [] },
	];
	it("lists the files whose every result passed, and only the remaining units among them", () => {
		for (const testCase of cases) {
			const passedFiles = prePushTest.passedFileSet({ testResults: testCase.results }, root);
			expect([...passedFiles], testCase.name).toEqual(testCase.expected);
		}
		expect(prePushTest.recordableUnits([a, b], new Set(["a.test.ts"]))).toEqual([a]);
	});
});

describe("outcomeOf", () => {
	const a = { project: "node-setup", file: "a.test.ts" };
	const b = { project: "node-setup", file: "b.test.ts" };
	const cases = [
		{ name: "everything passed", passed: [a, b], outsideError: false, exitCode: 0, failedFiles: [] },
		{ name: "one file not passed", passed: [a], outsideError: false, exitCode: 1, failedFiles: ["b.test.ts"] },
		{ name: "all passed but an error outside the tests", passed: [a, b], outsideError: true, exitCode: 1, failedFiles: [] },
		{ name: "nothing passed", passed: [], outsideError: false, exitCode: 1, failedFiles: ["a.test.ts", "b.test.ts"] },
	];
	it("exits 0 only when every selected file passed and no error is outside the tests", () => {
		for (const testCase of cases) {
			const outcome = prePushTest.outcomeOf({
				selected: [a, b],
				passed: testCase.passed,
				outsideError: testCase.outsideError,
			});
			expect(outcome.exitCode, testCase.name).toBe(testCase.exitCode);
			expect(outcome.failed.map((unit: { file: string }) => unit.file), testCase.name).toEqual(testCase.failedFiles);
		}
	});
});

type RunOptions = {
	failing?: string;
	outside?: boolean;
};

describe("pre-push-test script in a temporary repository", { timeout: 120000 }, () => {
	it("records passed files per content, reruns only the rest, and records nothing when dirty or on an error outside the tests", async () => {
		const workspace = await mkdtemp(join(tmpdir(), "pre-push-test-fixture-"));
		try {
			const repo = join(workspace, "repo");
			const stubDirectory = join(workspace, "bin");
			const stubLog = join(workspace, "stub-log.jsonl");
			const listFile = join(workspace, "list.json");
			await mkdir(repo);
			await mkdir(stubDirectory);
			const gitEnvironment = Object.fromEntries(
				Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
			);
			const git = (args: string[]) =>
				execFileSync("git", args, { cwd: repo, env: gitEnvironment, encoding: "utf8" }).trim();

			git(["init", "-q"]);
			git(["config", "user.name", "HiromiShikata"]);
			git(["config", "user.email", "shikata.hiromi@gmail.com"]);
			await writeFile(join(repo, "pnpm-lock.yaml"), "lockfile\n");
			await writeFile(join(repo, "a.test.ts"), "export const a = 1;\n");
			await writeFile(join(repo, "b.test.ts"), "export const b = 1;\n");
			await writeFile(join(repo, "c.test.ts"), "export const c = 1;\n");
			git(["add", "."]);
			git(["commit", "-q", "-m", "fixture"]);
			git(["update-ref", "refs/remotes/origin/main", "HEAD"]);

			const files = ["a.test.ts", "b.test.ts", "c.test.ts"];
			await writeFile(
				listFile,
				JSON.stringify(files.map((file) => ({ file: join(repo, file), projectName: "node-setup" }))),
			);
			const stubPath = join(stubDirectory, "pnpm");
			await writeFile(
				stubPath,
				[
					"#!/usr/bin/env node",
					'import { appendFileSync, readFileSync, writeFileSync } from "node:fs";',
					"const args = process.argv.slice(2);",
					'if (args[0] !== "exec" || args[1] !== "vitest") process.exit(2);',
					"const rest = args.slice(2);",
					'if (rest[0] === "list") {',
					'  process.stdout.write(readFileSync(process.env.STUB_LIST, "utf8"));',
					"  process.exit(0);",
					"}",
					'const outputArgument = rest.find((argument) => argument.startsWith("--outputFile.json="));',
					'const files = rest.filter((argument) => argument.startsWith("/"));',
					'const projectIndex = rest.indexOf("--project");',
					"const project = projectIndex === -1 ? null : rest[projectIndex + 1];",
					"appendFileSync(process.env.STUB_LOG, JSON.stringify({ files: files.map((file) => file.split(\"/\").at(-1)), project }) + \"\\n\");",
					'const failing = (process.env.STUB_FAILING ?? "").split(",").filter(Boolean);',
					"const outside = process.env.STUB_OUTSIDE === \"1\";",
					"const testResults = files.map((name) => ({",
					"  name,",
					'  status: failing.includes(name.split("/").at(-1)) ? "failed" : "passed",',
					"  assertionResults: [],",
					'  message: "",',
					"}));",
					"const anyFailed = testResults.some((result) => result.status !== \"passed\");",
					"writeFileSync(outputArgument.slice(\"--outputFile.json=\".length), JSON.stringify({",
					"  success: !anyFailed && !outside,",
					"  testResults,",
					"}));",
					"if (outside) process.stdout.write(\"     Errors  1 error\\n\");",
					"process.exit(anyFailed || outside ? 1 : 0);",
					"",
				].join("\n"),
			);
			await chmod(stubPath, 0o755);

			const recordDirectory = join(repo, ".git", "pre-push-test-passed");
			const listRecords = async () => {
				try {
					return (await readdir(recordDirectory)).sort();
				} catch {
					return [];
				}
			};
			const runScript = (options: RunOptions = {}) =>
				spawnSync(process.execPath, [scriptPath], {
					cwd: repo,
					encoding: "utf8",
					env: {
						...gitEnvironment,
						PATH: `${stubDirectory}:${process.env.PATH ?? ""}`,
						STUB_LIST: listFile,
						STUB_LOG: stubLog,
						STUB_FAILING: options.failing ?? "",
						STUB_OUTSIDE: options.outside ? "1" : "0",
					},
				});
			const readStubRuns = async () => {
				return (await readFile(stubLog, "utf8"))
					.trim()
					.split("\n")
					.map((line) => JSON.parse(line) as { files: string[]; project: string | null });
			};

			const firstRun = runScript({ failing: "b.test.ts" });
			expect(firstRun.status, firstRun.stdout + firstRun.stderr).toBe(1);
			expect(firstRun.stdout).toContain("selected 3, already passed for this content 0, running 3");
			expect(firstRun.stdout).toContain("b.test.ts");
			expect(await listRecords()).toHaveLength(1);
			const firstRecordName = (await listRecords())[0];
			expect(firstRecordName).toMatch(/^[0-9a-f]{64}\.json$/);

			const secondRun = runScript();
			expect(secondRun.status, secondRun.stdout + secondRun.stderr).toBe(0);
			expect(secondRun.stdout).toContain("selected 3, already passed for this content 2, running 1");
			const runs = await readStubRuns();
			expect(runs[0].files).toEqual(files);
			expect(runs[1].files).toEqual(["b.test.ts"]);
			expect(runs[1].project).toBe("node-setup");

			const changedFile = join(repo, "a.test.ts");
			await writeFile(changedFile, "export const a = 2;\n");
			git(["commit", "-qam", "change a"]);
			const changedRun = runScript();
			expect(changedRun.status, changedRun.stdout + changedRun.stderr).toBe(0);
			expect((await readStubRuns())[2].files).toEqual(files);
			expect(await listRecords()).toHaveLength(2);

			const recordsBeforeDirty = await listRecords();
			await writeFile(changedFile, "export const a = 3;\n");
			const dirtyRun = runScript();
			expect(dirtyRun.status, dirtyRun.stdout + dirtyRun.stderr).toBe(0);
			expect(dirtyRun.stdout).toContain("uncommitted changes");
			expect((await readStubRuns())[3].files).toEqual(files);
			expect(await listRecords()).toEqual(recordsBeforeDirty);
			git(["checkout", "--", "a.test.ts"]);

			git(["commit", "-q", "--allow-empty", "-m", "empty change"]);
			git(["update-ref", "refs/remotes/origin/main", "HEAD~1"]);
			const recordsBeforeError = await listRecords();
			const outsideRun = runScript({ outside: true });
			expect(outsideRun.status).toBe(1);
			expect(outsideRun.stderr).toContain("error outside the tests");
			expect((await readStubRuns())[4].files).toEqual(files);
			expect(await listRecords()).toEqual(recordsBeforeError);
		} finally {
			await rm(workspace, { recursive: true, force: true });
		}
	});
});
