import { spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it } from "vitest";

type Fixture = {
	base: string;
	fakeBin: string;
	sampleFile: string;
	stateDir: string;
	regularFile: string;
	logPath: string;
};

const seedScript = fileURLToPath(
	new URL("./seed-local-skill-map-sample.sh", import.meta.url),
);

const fakePnpmScript = [
	"#!/usr/bin/env bash",
	"{ printf '%s' \"$PWD\"; printf '\\t%s' \"$@\"; printf '\\n'; } >> \"$FAKE_PNPM_LOG\"",
	'if [ "$1" = exec ] && [ "$2" = tsx ]; then',
	'  for output_dir in "$@"; do :; done',
	'  : > "$output_dir/seed.sql"',
	'  printf \'recordings/sample-check.webm\\t%s\\n\' "$FAKE_SAMPLE_FILE" > "$output_dir/manifest.tsv"',
	"fi",
	"",
].join("\n");

const fixtures: Fixture[] = [];

const prepareFixture = (): Fixture => {
	const base = realpathSync(mkdtempSync(join(tmpdir(), "seed-skill-map-")));
	const fakeBin = join(base, "bin");
	mkdirSync(fakeBin);
	const pnpmPath = join(fakeBin, "pnpm");
	writeFileSync(pnpmPath, fakePnpmScript);
	chmodSync(pnpmPath, 0o755);
	const sampleFile = join(base, "sample-check.webm");
	writeFileSync(sampleFile, "sample");
	const stateDir = join(base, "state");
	mkdirSync(stateDir);
	const regularFile = join(base, "regular-file");
	writeFileSync(regularFile, "not a directory");
	const fixture: Fixture = {
		base,
		fakeBin,
		sampleFile,
		stateDir,
		regularFile,
		logPath: join(base, "pnpm.log"),
	};
	fixtures.push(fixture);
	return fixture;
};

afterEach(() => {
	for (const fixture of fixtures.splice(0)) {
		rmSync(fixture.base, { recursive: true, force: true });
	}
});

const runSeed = (fixture: Fixture, cwd: string, args: string[]) =>
	spawnSync("bash", [seedScript, ...args], {
		cwd,
		encoding: "utf8",
		env: {
			...process.env,
			PATH: `${fixture.fakeBin}:${process.env.PATH ?? ""}`,
			FAKE_PNPM_LOG: fixture.logPath,
			FAKE_SAMPLE_FILE: fixture.sampleFile,
		},
	});

const readInvocations = (logPath: string): string[][] =>
	existsSync(logPath)
		? readFileSync(logPath, "utf8")
				.split("\n")
				.filter((line) => line !== "")
				.map((line) => line.split("\t").slice(1))
		: [];

const persistToOf = (argv: string[]): string | undefined => {
	const index = argv.indexOf("--persist-to");
	return index === -1 ? undefined : argv[index + 1];
};

const refusalCases: {
	name: string;
	args: (fixture: Fixture) => string[];
}[] = [
	{ name: "no argument", args: () => [] },
	{ name: "empty string", args: () => [""] },
	{
		name: "path that does not exist",
		args: (fixture) => [join(fixture.base, "missing")],
	},
	{
		name: "path that is a regular file",
		args: (fixture) => [fixture.regularFile],
	},
];

const expectedSeedCalls = (stateDir: string) => [
	{ local: true, persistTo: stateDir },
	{ local: true, persistTo: stateDir },
];

const runAcceptedSeed = (fixture: Fixture, cwd: string, persistArg: string) => {
	const result = runSeed(fixture, cwd, [persistArg]);
	const wranglerCalls = readInvocations(fixture.logPath)
		.filter((argv) => argv.includes("wrangler"))
		.map((argv) => ({
			local: argv.includes("--local"),
			persistTo: persistToOf(argv),
		}));
	return { exitStatus: result.status, calls: wranglerCalls };
};

it("refuses a missing, empty, nonexistent or non-directory persist argument and runs no pnpm or wrangler command", () => {
	const fixture = prepareFixture();
	const outcomes = refusalCases.map(({ name, args }) => {
		const result = runSeed(fixture, fixture.base, args(fixture));
		return {
			name,
			refused:
				typeof result.status === "number" &&
				result.status !== 0 &&
				result.stderr.includes("refusing"),
			commandsRun: readInvocations(fixture.logPath).length,
		};
	});
	expect(outcomes).toEqual(
		refusalCases.map(({ name }) => ({
			name,
			refused: true,
			commandsRun: 0,
		})),
	);
});

it("passes an existing absolute persist directory to every local wrangler command as that absolute path", () => {
	const fixture = prepareFixture();
	expect(runAcceptedSeed(fixture, fixture.base, fixture.stateDir)).toEqual({
		exitStatus: 0,
		calls: expectedSeedCalls(fixture.stateDir),
	});
});

it("passes an existing relative persist directory to every local wrangler command as its absolute path", () => {
	const fixture = prepareFixture();
	expect(runAcceptedSeed(fixture, fixture.base, "state")).toEqual({
		exitStatus: 0,
		calls: expectedSeedCalls(fixture.stateDir),
	});
});
