import {
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";
import { getPlatformProxy } from "wrangler";
import { type D1Database, runBatch } from "../D1Database";

declare module "vitest" {
	interface ProvidedContext {
		d1TemplateDirectory: string;
	}
}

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

const writeConfigs = (directory: string): void => {
	const compatibilityDate = /^compatibility_date = "([^"]+)"$/m.exec(
		readFileSync(join(process.cwd(), "wrangler.toml"), "utf8"),
	)?.[1];
	if (compatibilityDate === undefined)
		throw new Error("wrangler.toml has no compatibility_date");
	const databaseConfig = `name = "d1-test"
compatibility_date = "${compatibilityDate}"

[[d1_databases]]
binding = "DB"
database_name = "d1-test"
database_id = "d1-test"
`;
	writeFileSync(join(directory, D1_TEST_CONFIG), databaseConfig);
	writeFileSync(
		join(directory, D1_WITH_RECORDINGS_TEST_CONFIG),
		`${databaseConfig}
[[r2_buckets]]
binding = "RECORDINGS"
bucket_name = "d1-test-recordings"
`,
	);
};

const buildTemplate = async (directory: string): Promise<void> => {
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

const includesDatabaseTest = (project: TestProject): boolean =>
	project.vitest.config.watch ||
	project.vitest.state
		.getPaths()
		.some((path) => readFileSync(path, "utf8").includes("D1TestDatabase"));

type Template = { directory: string; ready: Promise<void> };

const shared = globalThis as typeof globalThis & {
	d1TestDatabaseTemplate?: Template;
};

export default async function setup(project: TestProject) {
	if (!includesDatabaseTest(project)) return;
	if (shared.d1TestDatabaseTemplate === undefined) {
		const directory = mkdtempSync(join(tmpdir(), "d1-template-"));
		writeConfigs(directory);
		shared.d1TestDatabaseTemplate = {
			directory,
			ready: buildTemplate(directory),
		};
	}
	const template = shared.d1TestDatabaseTemplate;
	await template.ready;
	project.provide("d1TemplateDirectory", template.directory);
	return () => {
		rmSync(template.directory, { recursive: true, force: true });
		shared.d1TestDatabaseTemplate = undefined;
	};
}
