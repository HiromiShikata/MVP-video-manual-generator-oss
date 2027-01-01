import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getPlatformProxy } from "wrangler";
import { type D1Database, runBatch } from "../D1Database";

export const D1_TEST_CONFIG = "wrangler.toml";
export const D1_WITH_RECORDINGS_TEST_CONFIG = "wrangler.with-recordings.toml";
export const D1_TEST_STATE = "state";

export const readMigrationStatements = (): string[] => {
	const migrationDirectory = join(process.cwd(), "migrations");
	return readdirSync(migrationDirectory)
		.filter((fileName) => fileName.endsWith(".sql"))
		.sort()
		.flatMap((fileName) =>
			readFileSync(join(migrationDirectory, fileName), "utf8")
				.split(";")
				.map((statement) => statement.trim())
				.filter(Boolean),
		);
};

export const applyMigrations = async (database: D1Database): Promise<void> => {
	const statements = readMigrationStatements();
	const isPragma = (statement: string) => /^PRAGMA\b/i.test(statement);
	for (const statement of statements.filter(isPragma))
		await database.prepare(statement).run();
	await runBatch(
		database,
		statements
			.filter((statement) => !isPragma(statement))
			.map((statement) => database.prepare(statement)),
	);
};

const databaseConfig = (): string => {
	const compatibilityDate = /^compatibility_date = "([^"]+)"$/m.exec(
		readFileSync(join(process.cwd(), "wrangler.toml"), "utf8"),
	)?.[1];
	if (compatibilityDate === undefined)
		throw new Error("wrangler.toml has no compatibility_date");
	return `name = "d1-test"
compatibility_date = "${compatibilityDate}"

[[d1_databases]]
binding = "DB"
database_name = "d1-test"
database_id = "d1-test"
`;
};

const writeConfigs = (directory: string): void => {
	const config = databaseConfig();
	writeFileSync(join(directory, D1_TEST_CONFIG), config);
	writeFileSync(
		join(directory, D1_WITH_RECORDINGS_TEST_CONFIG),
		`${config}
[[r2_buckets]]
binding = "RECORDINGS"
bucket_name = "d1-test-recordings"
`,
	);
};

const buildTemplate = async (directory: string): Promise<void> => {
	writeConfigs(directory);
	const proxy = await getPlatformProxy<{ DB: D1Database }>({
		configPath: join(directory, D1_TEST_CONFIG),
		persist: { path: join(directory, D1_TEST_STATE) },
	});
	try {
		await applyMigrations(proxy.env.DB);
	} finally {
		await proxy.dispose();
	}
};

const templateKey = (): string => {
	const migrationDirectory = join(process.cwd(), "migrations");
	const hash = createHash("sha256")
		.update(readFileSync(fileURLToPath(import.meta.url)))
		.update(databaseConfig());
	for (const fileName of readdirSync(migrationDirectory).sort())
		hash
			.update(`\0${fileName}\0`)
			.update(readFileSync(join(migrationDirectory, fileName)));
	return hash.digest("hex");
};

export const ensureD1TestTemplate = async (
	cacheDirectory = join(process.cwd(), "node_modules/.cache/d1-test-template"),
	build: (directory: string) => Promise<void> = buildTemplate,
): Promise<string> => {
	const templateDirectory = join(cacheDirectory, templateKey());
	if (existsSync(templateDirectory)) return templateDirectory;
	mkdirSync(cacheDirectory, { recursive: true });
	const buildDirectory = mkdtempSync(join(cacheDirectory, "building-"));
	try {
		await build(buildDirectory);
		renameSync(buildDirectory, templateDirectory);
	} catch (error) {
		if (!existsSync(templateDirectory)) throw error;
	} finally {
		rmSync(buildDirectory, { recursive: true, force: true });
	}
	return templateDirectory;
};
