import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const RECORD_DIRECTORY_NAME = "pre-push-test-passed";
const ANSI_ESCAPE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
const ERRORS_SUMMARY_LINE = /^\s*Errors\s+\d+\s+errors?\s*$/m;

export function selectionKey({ treeSha, originMainSha, lockfileBytes, nodeVersion }) {
	const hash = createHash("sha256");
	hash.update(`${treeSha}\n${originMainSha}\n${nodeVersion}\n`);
	hash.update(lockfileBytes);
	return hash.digest("hex");
}

export function unitKey(unit) {
	return `${unit.project}\n${unit.file}`;
}

function compareUnits(left, right) {
	const leftKey = unitKey(left);
	const rightKey = unitKey(right);
	if (leftKey < rightKey) return -1;
	if (leftKey > rightKey) return 1;
	return 0;
}

export function parseSelection(listJson, root) {
	const entries = JSON.parse(listJson);
	if (!Array.isArray(entries)) throw new Error("vitest list output is not an array");
	return entries
		.map((entry) => ({
			project: String(entry.projectName ?? ""),
			file: relative(root, entry.file),
		}))
		.sort(compareUnits);
}

export function remainingUnits(selected, passed) {
	const done = new Set(passed.map(unitKey));
	return selected.filter((unit) => !done.has(unitKey(unit)));
}

export function mergeUnits(existing, added) {
	const byKey = new Map();
	for (const unit of [...existing, ...added]) byKey.set(unitKey(unit), unit);
	return [...byKey.values()].sort(compareUnits);
}

export function passedFileSet(report, root) {
	const outcomes = new Map();
	for (const result of report.testResults) {
		const file = relative(root, result.name);
		outcomes.set(file, (outcomes.get(file) ?? true) && result.status === "passed");
	}
	return new Set([...outcomes].filter(([, passed]) => passed).map(([file]) => file));
}

export function recordableUnits(remaining, passedFiles) {
	return remaining.filter((unit) => passedFiles.has(unit.file));
}

export function hasOutsideError({ exitCode, report, output }) {
	if (report === null) return true;
	if (ERRORS_SUMMARY_LINE.test(output.replace(ANSI_ESCAPE, ""))) return true;
	const someFileFailed = report.testResults.some((result) => result.status !== "passed");
	return !someFileFailed && (exitCode !== 0 || report.success !== true);
}

export function outcomeOf({ selected, passed, outsideError }) {
	const passedKeys = new Set(passed.map(unitKey));
	const failed = selected.filter((unit) => !passedKeys.has(unitKey(unit)));
	const exitCode = !outsideError && failed.length === 0 ? 0 : 1;
	return { exitCode, failed };
}

export async function readRecord(recordDirectory, key) {
	try {
		const parsed = JSON.parse(await readFile(join(recordDirectory, `${key}.json`), "utf8"));
		if (!Array.isArray(parsed.passed)) throw new Error("record has no passed array");
		return parsed.passed;
	} catch (error) {
		if (error.code === "ENOENT") return [];
		throw error;
	}
}

export async function writeRecord(recordDirectory, key, passed) {
	await mkdir(recordDirectory, { recursive: true });
	const target = join(recordDirectory, `${key}.json`);
	const temporary = `${target}.${process.pid}.tmp`;
	await writeFile(temporary, `${JSON.stringify({ passed }, null, 2)}\n`);
	await rename(temporary, target);
}

function git(args, cwd) {
	return execFileSync("git", args, {
		cwd,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	}).trim();
}

function runCommand(command, args, cwd) {
	return new Promise((resolvePromise) => {
		const child = spawn(command, args, {
			cwd,
			env: process.env,
			stdio: ["ignore", "pipe", "pipe"],
		});
		let stdout = "";
		let stderr = "";
		child.stdout.setEncoding("utf8");
		child.stderr.setEncoding("utf8");
		child.stdout.on("data", (chunk) => {
			stdout += chunk;
		});
		child.stderr.on("data", (chunk) => {
			stderr += chunk;
		});
		child.on("error", (error) => {
			resolvePromise({ code: 1, stdout, stderr: `${stderr}${error.message}\n` });
		});
		child.on("close", (code) => {
			resolvePromise({ code: code ?? 1, stdout, stderr });
		});
	});
}

async function runVitestOnFiles(root, remaining) {
	const directory = await mkdtemp(join(tmpdir(), "pre-push-test-"));
	try {
		const outputFile = join(directory, "report.json");
		const files = [...new Set(remaining.map((unit) => join(root, unit.file)))];
		const projects = [...new Set(remaining.map((unit) => unit.project))];
		const projectArguments =
			projects.length === 1 && projects[0] !== "" ? ["--project", projects[0]] : [];
		const result = await runCommand(
			"pnpm",
			[
				"exec",
				"vitest",
				"run",
				...files,
				...projectArguments,
				"--reporter=default",
				"--reporter=json",
				`--outputFile.json=${outputFile}`,
			],
			root,
		);
		process.stdout.write(result.stdout);
		process.stderr.write(result.stderr);
		let report = null;
		try {
			report = JSON.parse(await readFile(outputFile, "utf8"));
		} catch {
			report = null;
		}
		return { exitCode: result.code, report, output: `${result.stdout}\n${result.stderr}` };
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}

function describeUnit(unit) {
	return unit.project === "" ? unit.file : `${unit.file} (${unit.project})`;
}

async function main() {
	const root = git(["rev-parse", "--show-toplevel"], process.cwd());
	const list = await runCommand(
		"pnpm",
		["exec", "vitest", "list", "--filesOnly", "--json", "--changed", "origin/main"],
		root,
	);
	if (list.code !== 0) {
		process.stderr.write(list.stderr);
		throw new Error("vitest list failed");
	}
	const selected = parseSelection(list.stdout, root);
	const dirty = git(["status", "--porcelain"], root) !== "";
	const recordDirectory = resolve(root, git(["rev-parse", "--git-path", RECORD_DIRECTORY_NAME], root));
	const key = dirty
		? null
		: selectionKey({
				treeSha: git(["rev-parse", "HEAD^{tree}"], root),
				originMainSha: git(["rev-parse", "refs/remotes/origin/main"], root),
				lockfileBytes: await readFile(join(root, "pnpm-lock.yaml")),
				nodeVersion: process.version,
			});
	const recordedBefore = key === null ? [] : await readRecord(recordDirectory, key);
	const remaining = remainingUnits(selected, recordedBefore);
	const alreadyPassed = selected.length - remaining.length;
	const reason = dirty ? " (uncommitted changes: running everything, recording nothing)" : "";
	process.stdout.write(
		`pre-push test: selected ${selected.length}, already passed for this content ${alreadyPassed}, running ${remaining.length}${reason}.\n`,
	);

	let outsideError = false;
	let passedInRun = [];
	if (remaining.length > 0) {
		const run = await runVitestOnFiles(root, remaining);
		outsideError = hasOutsideError({
			exitCode: run.exitCode,
			report: run.report,
			output: run.output,
		});
		if (run.report !== null) {
			passedInRun = recordableUnits(remaining, passedFileSet(run.report, root));
		}
	}
	if (outsideError) {
		process.stderr.write("pre-push test: vitest reported an error outside the tests; nothing was recorded from this run.\n");
	} else if (key !== null && passedInRun.length > 0) {
		await writeRecord(recordDirectory, key, mergeUnits(recordedBefore, passedInRun));
	}

	const passed = outsideError ? recordedBefore : [...recordedBefore, ...passedInRun];
	const outcome = outcomeOf({ selected, passed, outsideError });
	if (outcome.failed.length > 0) {
		for (const unit of outcome.failed) process.stdout.write(`failed or not run: ${describeUnit(unit)}\n`);
		process.stdout.write(`pre-push test: ${outcome.failed.length} of ${selected.length} selected files remain unpassed.\n`);
	}
	return outcome.exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	try {
		process.exitCode = await main();
	} catch (error) {
		process.stderr.write(`pre-push test: ${error.message}\n`);
		process.exitCode = 1;
	}
}
