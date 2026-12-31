import { spawnSync } from "node:child_process";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";

const temporaryDirectories: string[] = [];

afterEach(() => {
	for (const directory of temporaryDirectories.splice(0))
		rmSync(directory, { recursive: true, force: true });
});

const makeFixture = () => {
	const directory = mkdtempSync(join(tmpdir(), "run-e2e-test-"));
	temporaryDirectories.push(directory);
	const binDirectory = join(directory, "bin");
	const logPath = join(directory, "commands.log");
	const pnpmPath = join(binDirectory, "pnpm");
	const playwrightPath = join(binDirectory, "playwright");
	const executable = [
		"#!/usr/bin/env bash",
		'command_name="${' + '0##*/}"',
		'printf \'%s|%s|%s\\n\' "$command_name" "$*" "${' +
			'E2E_FEATURE_FLAGS-}" >> "$E2E_COMMAND_LOG"',
	].join("\n");
	const failingExecutable = [
		executable,
		'if [ "${' +
			'E2E_FAIL_PLAYWRIGHT-}" = 1 ] && [ "$command_name" = playwright ]; then exit 7; fi',
	].join("\n");
	mkdirSync(binDirectory);
	writeFileSync(pnpmPath, executable);
	writeFileSync(playwrightPath, failingExecutable);
	chmodSync(pnpmPath, 0o755);
	chmodSync(playwrightPath, 0o755);
	return { binDirectory, logPath };
};

const runE2e = (environmentOverrides: Record<string, string>) => {
	const fixture = makeFixture();
	const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
		scripts: { e2e: string };
	};
	const result = spawnSync("sh", ["-c", packageJson.scripts.e2e], {
		cwd: process.cwd(),
		env: {
			...process.env,
			...environmentOverrides,
			PATH: `${fixture.binDirectory}:${process.env.PATH ?? ""}`,
			E2E_COMMAND_LOG: fixture.logPath,
		},
		encoding: "utf8",
	});
	return { fixture, result };
};

it("pins the e2e command sequence and feature flags", () => {
	const { fixture, result } = runE2e({});

	expect(result.status).toBe(0);
	expect(readFileSync(fixture.logPath, "utf8").trim().split("\n")).toEqual([
		"pnpm|run build|",
		"playwright|test --grep-invert @flag-on|@brand-on|",
		"playwright|test --grep-invert @flag-off|@brand|e2e-base,recording,manual,work-sharing,work-list,user-edit,settings,manual-step-scenes,skill-map,bulk-upload",
		"playwright|test --grep @brand-on|e2e-base,recording,manual,work-sharing,work-list,brand",
		"playwright|test src/ui/empty-state|e2e-base,recording,manual,work-sharing,work-list,empty-state,bulk-upload",
	]);
});

it("stops after the first failing command", () => {
	const { fixture, result } = runE2e({ E2E_FAIL_PLAYWRIGHT: "1" });

	expect(result.status).toBe(7);
	expect(readFileSync(fixture.logPath, "utf8").trim().split("\n")).toEqual([
		"pnpm|run build|",
		"playwright|test --grep-invert @flag-on|@brand-on|",
	]);
});
