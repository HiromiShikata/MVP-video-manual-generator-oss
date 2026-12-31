import { execFile } from "node:child_process";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { hashPassword } from "../../src/domain/account/hashPassword";
import {
	buildSkillMapSampleObjects,
	buildSkillMapSampleSqlChunks,
	buildSkillMapSampleStatements,
	type SampleObject,
	type SampleStatement,
	sampleR2Bucket,
	sqlLiteral,
} from "./skill-map-sample/sampleCompany";

export const seedTargetEnvironment = "staging";
export const seedPasswordVariable = "STAGING_SAMPLE_LOGIN_PASSWORD";
export const seedDatabaseBinding = "DB";
export const seedUploadConcurrency = 8;
const deleteKeysPerStatement = 100;

export type SeedMode = "remote" | "local";

export type ParsedSeedArguments =
	{ ok: true; mode: SeedMode } | { ok: false; reason: string };

export const parseSeedArguments = (
	target: string | undefined,
	mode: string | undefined,
): ParsedSeedArguments => {
	if (target !== seedTargetEnvironment)
		return {
			ok: false,
			reason: `the target must be exactly "${seedTargetEnvironment}"; nothing was written`,
		};
	if (mode !== "remote" && mode !== "local")
		return {
			ok: false,
			reason: "the mode must be remote or local; nothing was written",
		};
	return { ok: true, mode };
};

export const buildSampleResetStatements = (
	statements: SampleStatement[],
): string[] => {
	const keysByTable = new Map<
		string,
		{ column: string; keys: string[]; seen: Set<string> }
	>();
	for (const statement of statements) {
		const match = /^INSERT INTO (\w+) \((\w+)/.exec(statement.query);
		if (match === null) throw new Error("a sample statement is not an INSERT");
		const [, table, column] = match;
		const key = statement.values[0];
		if (typeof key !== "string" || key.length === 0)
			throw new Error(`the first value of ${table} is not a key`);
		let entry = keysByTable.get(table);
		if (entry === undefined) {
			entry = { column, keys: [], seen: new Set() };
			keysByTable.set(table, entry);
		}
		if (!entry.seen.has(key)) {
			entry.seen.add(key);
			entry.keys.push(key);
		}
	}
	const lines: string[] = [];
	const tablesChildFirst = [...keysByTable.entries()].reverse();
	for (const [table, entry] of tablesChildFirst)
		for (
			let start = 0;
			start < entry.keys.length;
			start += deleteKeysPerStatement
		) {
			const literals = entry.keys
				.slice(start, start + deleteKeysPerStatement)
				.map((key) => sqlLiteral(key))
				.join(", ");
			lines.push(
				`DELETE FROM ${table} WHERE ${entry.column} IN (${literals});`,
			);
		}
	return lines.length === 0 ? [] : [lines.join("\n")];
};

export const buildStagingSeedSqlChunks = (passwordHash: string): string[] => [
	...buildSampleResetStatements(buildSkillMapSampleStatements(passwordHash)),
	...buildSkillMapSampleSqlChunks(passwordHash),
];

export const runWranglerCommand = (
	args: string[],
	environment: NodeJS.ProcessEnv,
): Promise<void> => {
	const [program, ...prefix] = (
		environment.SAMPLE_SEED_WRANGLER ?? "pnpm exec wrangler"
	)
		.split(" ")
		.filter((part) => part.length > 0);
	return new Promise((resolve, reject) => {
		execFile(
			program,
			[...prefix, ...args],
			{ env: environment, maxBuffer: 16 * 1024 * 1024 },
			(error, _stdout, stderr) => {
				if (error === null) {
					resolve();
					return;
				}
				const exitCode = (error as { code?: number | string }).code;
				const lastLines = stderr
					.split("\n")
					.map((line) => line.trim())
					.filter((line) => line.length > 0)
					.slice(-4)
					.join(" | ");
				reject(
					new Error(
						`wrangler ${args.slice(0, 3).join(" ")} failed (exit ${String(exitCode)}): ${lastLines.slice(0, 600)}`,
					),
				);
			},
		);
	});
};

export const uploadConcurrencyFor = (mode: SeedMode): number =>
	mode === "local" ? 1 : seedUploadConcurrency;

const modeArguments = (mode: SeedMode, environment: NodeJS.ProcessEnv) =>
	mode === "local"
		? [
				"--local",
				...(environment.SAMPLE_SEED_PERSIST_TO
					? ["--persist-to", environment.SAMPLE_SEED_PERSIST_TO]
					: []),
			]
		: ["--remote"];

export const buildDatabaseCommandArguments = (
	subcommand: string[],
	mode: SeedMode,
	environment: NodeJS.ProcessEnv,
): string[] => [
	"d1",
	...subcommand,
	seedDatabaseBinding,
	"--env",
	seedTargetEnvironment,
	...modeArguments(mode, environment),
];

export const buildR2PutArguments = (
	objectKey: string,
	filePath: string,
	mode: SeedMode,
	environment: NodeJS.ProcessEnv,
): string[] => [
	"r2",
	"object",
	"put",
	`${sampleR2Bucket}/${objectKey}`,
	"--file",
	filePath,
	"--env",
	seedTargetEnvironment,
	...modeArguments(mode, environment),
];

const runWithConcurrency = async <T>(
	items: T[],
	limit: number,
	task: (item: T) => Promise<void>,
): Promise<void> => {
	let next = 0;
	const workers = Array.from(
		{ length: Math.min(limit, items.length) },
		async () => {
			while (next < items.length) {
				const item = items[next];
				next += 1;
				await task(item);
			}
		},
	);
	await Promise.all(workers);
};

const childEnvironment = (
	environment: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv => {
	const { [seedPasswordVariable]: _password, ...rest } = environment;
	return { ...rest, WRANGLER_SEND_METRICS: "false" };
};

const assertSourceFilesExist = async (objects: SampleObject[]) => {
	for (const object of objects)
		if ("file" in object.source) await access(object.source.file);
};

export const runStagingSampleSeed = async (
	argumentsList: string[],
	environment: NodeJS.ProcessEnv,
	log: (line: string) => void,
	selectedObjects?: SampleObject[],
): Promise<number> => {
	const parsed = parseSeedArguments(argumentsList[0], argumentsList[1]);
	if (!parsed.ok) {
		log(`refused: ${parsed.reason}`);
		return 1;
	}
	const password = environment[seedPasswordVariable];
	if (password === undefined || password.length === 0) {
		log(
			`refused: the ${seedPasswordVariable} secret is not set; nothing was written`,
		);
		return 1;
	}
	const objects = selectedObjects ?? buildSkillMapSampleObjects();
	try {
		await assertSourceFilesExist(objects);
	} catch {
		log("refused: a sample source file is missing; nothing was written");
		return 1;
	}

	const mode = parsed.mode;
	const passwordHash = await hashPassword(password);
	const sqlChunks = buildStagingSeedSqlChunks(passwordHash);
	const childEnv = childEnvironment(environment);
	const workDirectory = await mkdtemp(join(tmpdir(), "staging-sample-seed-"));
	try {
		await runWranglerCommand(
			buildDatabaseCommandArguments(["migrations", "apply"], mode, environment),
			childEnv,
		);
		for (const [index, chunk] of sqlChunks.entries()) {
			const sqlPath = join(workDirectory, `chunk-${index}.sql`);
			await writeFile(sqlPath, `${chunk}\n`);
			await runWranglerCommand(
				[
					...buildDatabaseCommandArguments(["execute"], mode, environment),
					"--file",
					sqlPath,
				],
				childEnv,
			);
		}

		await runWithConcurrency(
			objects.map((object, index) => ({ object, index })),
			uploadConcurrencyFor(mode),
			async ({ object, index }) => {
				let filePath: string;
				if ("file" in object.source) filePath = object.source.file;
				else {
					filePath = join(workDirectory, `object-${index}`);
					await writeFile(filePath, object.source.text);
				}
				await runWranglerCommand(
					buildR2PutArguments(object.key, filePath, mode, environment),
					childEnv,
				);
			},
		);
		log(
			`seeded the ${seedTargetEnvironment} sample: mode=${mode} sql-chunks=${sqlChunks.length} r2-objects=${objects.length}`,
		);
		return 0;
	} catch (error) {
		log(`failed: ${(error as Error).message}`);
		return 1;
	} finally {
		await rm(workDirectory, { recursive: true, force: true });
	}
};

const isEntryPoint =
	process.argv[1] !== undefined &&
	import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
	runStagingSampleSeed(process.argv.slice(2), process.env, (line) =>
		process.stderr.write(`${line}\n`),
	).then((code) => {
		process.exitCode = code;
	});
}
