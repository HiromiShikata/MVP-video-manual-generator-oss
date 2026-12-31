import { spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "smol-toml";
import { afterEach, describe, expect, it } from "vitest";
import {
	buildDatabaseCommandArguments,
	buildR2PutArguments,
	buildSampleResetStatements,
	parseSeedArguments,
} from "./seed-staging-skill-map-sample";
import {
	buildSkillMapSampleObjects,
	sampleR2Bucket,
} from "./skill-map-sample/sampleCompany";

const repositoryRoot = resolve(
	fileURLToPath(new URL("../..", import.meta.url)),
);
const seedScript = join(
	repositoryRoot,
	"scripts/e2e/seed-staging-skill-map-sample.ts",
);
const seedModulePath = join(
	repositoryRoot,
	"scripts/e2e/seed-staging-skill-map-sample",
);
const sampleModulePath = join(
	repositoryRoot,
	"scripts/e2e/skill-map-sample/sampleCompany",
);
const tsxBinary = join(repositoryRoot, "node_modules/.bin/tsx");
const password = "unit-test-password-value-7f3a";
// The process-level tests start the real program once per object, so they seed
// only this many of the sample objects. The argument of every object is checked
// without a process in the "seed arguments" tests below.
const processTestObjectCount = 3;
const temporaryDirectories: string[] = [];

afterEach(() => {
	for (const directory of temporaryDirectories.splice(0))
		rmSync(directory, { recursive: true, force: true });
});

const makeFixture = () => {
	const base = mkdtempSync(join(tmpdir(), "staging-seed-test-"));
	temporaryDirectories.push(base);
	const captureDirectory = join(base, "capture");
	const persistDirectory = join(base, "persist");
	const logPath = join(base, "stub.log");
	const stubPath = join(base, "wrangler-stub.sh");
	writeFileSync(
		stubPath,
		[
			"#!/usr/bin/env bash",
			"set -euo pipefail",
			'printf \'%s\\n\' "$*" >> "$STUB_LOG"',
			"previous=",
			'for argument in "$@"; do',
			'  if [ "$previous" = "--file" ]; then cp "$argument" "$(mktemp "$STUB_CAPTURE/capture.XXXXXX")"; fi',
			'  previous="$argument"',
			"done",
			"",
		].join("\n"),
	);
	chmodSync(stubPath, 0o755);
	mkdirSync(captureDirectory);
	const limitedSeedPath = join(base, "seed-limited-objects.mts");
	writeFileSync(
		limitedSeedPath,
		[
			`import { runStagingSampleSeed } from ${JSON.stringify(seedModulePath)};`,
			`import { buildSkillMapSampleObjects } from ${JSON.stringify(sampleModulePath)};`,
			"runStagingSampleSeed(",
			"\tprocess.argv.slice(2),",
			"\tprocess.env,",
			'\t(line) => process.stderr.write(line + "\\n"),',
			`\tbuildSkillMapSampleObjects().slice(0, ${processTestObjectCount}),`,
			").then((code) => {",
			"\tprocess.exitCode = code;",
			"});",
			"",
		].join("\n"),
	);
	return {
		base,
		captureDirectory,
		persistDirectory,
		logPath,
		stubPath,
		limitedSeedPath,
	};
};

const runSeed = (
	fixture: ReturnType<typeof makeFixture>,
	argumentsList: string[],
	environmentOverrides: Record<string, string | undefined>,
	script: string = seedScript,
) => {
	const environment: Record<string, string> = {
		PATH: process.env.PATH ?? "",
		HOME: process.env.HOME ?? "",
		SAMPLE_SEED_WRANGLER: fixture.stubPath,
		STUB_LOG: fixture.logPath,
		STUB_CAPTURE: fixture.captureDirectory,
	};
	for (const [key, value] of Object.entries(environmentOverrides))
		if (value !== undefined) environment[key] = value;
	const result = spawnSync(tsxBinary, [script, ...argumentsList], {
		cwd: repositoryRoot,
		env: environment,
		encoding: "utf8",
		timeout: 120000,
	});
	const stubCalls = existsSync(fixture.logPath)
		? readFileSync(fixture.logPath, "utf8")
				.split("\n")
				.filter((line) => line.length > 0)
		: [];
	return {
		exitCode: result.status,
		output: `${result.stdout}${result.stderr}`,
		stubCalls,
	};
};

const stubCaptures = (fixture: ReturnType<typeof makeFixture>): string[] =>
	existsSync(fixture.captureDirectory)
		? readdirSync(fixture.captureDirectory).map((name) =>
				readFileSync(join(fixture.captureDirectory, name), "utf8"),
			)
		: [];

const refusedTargetCases: { name: string; arguments: string[] }[] = [
	{ name: "no target and no mode", arguments: [] },
	{ name: "empty target", arguments: ["", "remote"] },
	{ name: "production target", arguments: ["production", "remote"] },
	{
		name: "the production worker name",
		arguments: ["mvp-video-manual-generator", "remote"],
	},
	{ name: "uppercase target", arguments: ["Staging", "remote"] },
	{ name: "target with a trailing space", arguments: ["staging ", "remote"] },
	{ name: "target without a mode", arguments: ["staging"] },
	{ name: "unknown mode", arguments: ["staging", "production"] },
];

describe("parseSeedArguments", () => {
	const cases: {
		name: string;
		target: string | undefined;
		mode: string | undefined;
		expectedOk: boolean;
	}[] = [
		{
			name: "staging with remote",
			target: "staging",
			mode: "remote",
			expectedOk: true,
		},
		{
			name: "staging with local",
			target: "staging",
			mode: "local",
			expectedOk: true,
		},
		{
			name: "missing target",
			target: undefined,
			mode: "remote",
			expectedOk: false,
		},
		{ name: "empty target", target: "", mode: "remote", expectedOk: false },
		{
			name: "production",
			target: "production",
			mode: "remote",
			expectedOk: false,
		},
		{
			name: "missing mode",
			target: "staging",
			mode: undefined,
			expectedOk: false,
		},
	];
	for (const testCase of cases)
		it(`returns ok=${testCase.expectedOk} for ${testCase.name}`, () => {
			expect(parseSeedArguments(testCase.target, testCase.mode).ok).toBe(
				testCase.expectedOk,
			);
		});
});

describe("buildSampleResetStatements", () => {
	it("deletes only keys the sample inserts and never names another tenant", () => {
		const statements = [
			{
				query: "INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)",
				values: ["tenant-sample", "sample"],
			},
			{
				query:
					"INSERT INTO users (user_id, tenant_id, display_name) VALUES (?, ?, ?)",
				values: ["user-sample-a", "tenant-sample", "A"],
			},
			{
				query:
					"INSERT INTO users (user_id, tenant_id, display_name) VALUES (?, ?, ?)",
				values: ["user-sample-a", "tenant-sample", "A"],
			},
		];
		const sql = buildSampleResetStatements(statements).join("\n");
		expect(sql.indexOf("DELETE FROM users")).toBeLessThan(
			sql.indexOf("DELETE FROM tenants"),
		);
		expect(sql.match(/user-sample-a/g)).toHaveLength(1);
		expect(sql).not.toContain("tenant-other");
	});
});

describe("seed arguments", () => {
	const persistDirectory = "/tmp/unit-test-persist";
	it("builds the D1 command with --remote and the staging binding", () => {
		expect(
			buildDatabaseCommandArguments(["migrations", "apply"], "remote", {}),
		).toEqual([
			"d1",
			"migrations",
			"apply",
			"DB",
			"--env",
			"staging",
			"--remote",
		]);
	});

	it("builds the D1 command with --local and the persistence directory", () => {
		expect(
			buildDatabaseCommandArguments(["execute"], "local", {
				SAMPLE_SEED_PERSIST_TO: persistDirectory,
			}),
		).toEqual([
			"d1",
			"execute",
			"DB",
			"--env",
			"staging",
			"--local",
			"--persist-to",
			persistDirectory,
		]);
	});

	it("builds the R2 put of every sample object with --remote and no --local", () => {
		const objects = buildSkillMapSampleObjects();
		expect(objects.length).toBeGreaterThan(processTestObjectCount);
		for (const object of objects) {
			const argumentsList = buildR2PutArguments(
				object.key,
				"/tmp/unit-test-object",
				"remote",
				{},
			);
			expect(argumentsList.join(" ")).toBe(
				`r2 object put ${sampleR2Bucket}/${object.key} --file /tmp/unit-test-object --env staging --remote`,
			);
		}
	});

	it("builds the local R2 put of every sample object with --local and the persistence directory", () => {
		const objects = buildSkillMapSampleObjects();
		for (const object of objects) {
			const argumentsList = buildR2PutArguments(
				object.key,
				"/tmp/unit-test-object",
				"local",
				{ SAMPLE_SEED_PERSIST_TO: persistDirectory },
			);
			expect(argumentsList).not.toContain("--remote");
			expect(argumentsList.slice(-3)).toEqual([
				"--local",
				"--persist-to",
				persistDirectory,
			]);
		}
	});
});

describe("refused targets", () => {
	for (const testCase of refusedTargetCases)
		it(`refuses ${testCase.name} before any wrangler call`, () => {
			const fixture = makeFixture();
			const result = runSeed(fixture, testCase.arguments, {
				STAGING_SAMPLE_LOGIN_PASSWORD: password,
			});
			expect(result.exitCode).toBe(1);
			expect(result.stubCalls).toEqual([]);
			expect(result.output).toContain("nothing was written");
			expect(result.output).not.toContain(password);
		});
});

describe("missing password secret", () => {
	const cases = [
		{ name: "unset", value: undefined },
		{ name: "empty", value: "" },
	];
	for (const testCase of cases)
		it(`refuses a ${testCase.name} password before any wrangler call`, () => {
			const fixture = makeFixture();
			const result = runSeed(fixture, ["staging", "remote"], {
				STAGING_SAMPLE_LOGIN_PASSWORD: testCase.value,
			});
			expect(result.exitCode).toBe(1);
			expect(result.stubCalls).toEqual([]);
			expect(result.output).toContain("STAGING_SAMPLE_LOGIN_PASSWORD");
		});
});

describe("accepted runs against a stub wrangler", () => {
	it("migrates, resets and inserts the sample, then uploads R2 objects, all with --remote and the staging binding", () => {
		const fixture = makeFixture();
		const result = runSeed(
			fixture,
			["staging", "remote"],
			{ STAGING_SAMPLE_LOGIN_PASSWORD: password },
			fixture.limitedSeedPath,
		);
		expect(result.exitCode).toBe(0);
		expect(result.stubCalls[0]).toBe(
			"d1 migrations apply DB --env staging --remote",
		);
		const d1Calls = result.stubCalls.filter((call) =>
			call.startsWith("d1 execute"),
		);
		expect(d1Calls.length).toBeGreaterThan(0);
		for (const call of d1Calls)
			expect(call).toMatch(/^d1 execute DB --env staging --remote --file /);
		const r2Calls = result.stubCalls.filter((call) =>
			call.startsWith("r2 object put"),
		);
		expect(r2Calls.length).toBeGreaterThan(0);
		for (const call of r2Calls)
			expect(call).toMatch(
				new RegExp(
					`^r2 object put ${sampleR2Bucket}/.+ --file .+ --env staging --remote$`,
				),
			);
		expect(result.stubCalls.join("\n")).not.toContain("--local");
		expect(result.stubCalls.join("\n")).not.toContain("production");
	});

	it("names the staging R2 bucket that wrangler.toml declares", () => {
		const wrangler = parse(
			readFileSync(join(repositoryRoot, "wrangler.toml"), "utf8"),
		) as { env: { staging: { r2_buckets: { bucket_name: string }[] } } };
		expect(sampleR2Bucket).toBe(wrangler.env.staging.r2_buckets[0].bucket_name);
	});

	it("never writes the password in the output, the logged calls or any uploaded or executed file", () => {
		const fixture = makeFixture();
		const result = runSeed(
			fixture,
			["staging", "remote"],
			{ STAGING_SAMPLE_LOGIN_PASSWORD: password },
			fixture.limitedSeedPath,
		);
		expect(result.exitCode).toBe(0);
		expect(result.output).not.toContain(password);
		expect(result.stubCalls.join("\n")).not.toContain(password);
		const captures = stubCaptures(fixture);
		expect(captures.length).toBeGreaterThan(0);
		for (const capture of captures) expect(capture).not.toContain(password);
	});

	it("runs against --local with the persistence directory when the mode is local", () => {
		const fixture = makeFixture();
		const result = runSeed(
			fixture,
			["staging", "local"],
			{
				STAGING_SAMPLE_LOGIN_PASSWORD: password,
				SAMPLE_SEED_PERSIST_TO: fixture.persistDirectory,
			},
			fixture.limitedSeedPath,
		);
		expect(result.exitCode).toBe(0);
		expect(result.stubCalls.join("\n")).not.toContain("--remote");
		expect(result.stubCalls[0]).toBe(
			`d1 migrations apply DB --env staging --local --persist-to ${fixture.persistDirectory}`,
		);
	});
});
