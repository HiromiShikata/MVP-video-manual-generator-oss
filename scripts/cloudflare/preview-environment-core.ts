import { parse, stringify } from "smol-toml";

export type PreviewRunWrangler = (argumentsList: string[]) => {
	status: number;
	stdout: string;
	stderr: string;
};

export type AccountTable = {
	table: string;
	targetColumns: string[];
	rows: Record<string, string | number | null>[];
};

export const ACCOUNT_TABLES = [
	"tenants",
	"organizations",
	"positions",
	"roles",
	"role_permissions",
	"users",
	"user_roles",
	"user_organization_positions",
	"user_organizations",
] as const;

const previewWorkerDomain = "web-proxy-script.workers.dev";

export function previewEnvironmentName(prNumber: number): string {
	if (!Number.isInteger(prNumber) || prNumber <= 0)
		throw new Error("PR number must be a positive integer");
	return `mvp-vmg-staging-pr${prNumber}`;
}

export function previewEnvironmentUrl(prNumber: number): string {
	return `https://${previewEnvironmentName(prNumber)}.${previewWorkerDomain}`;
}

function runChecked(
	runWrangler: PreviewRunWrangler,
	argumentsList: string[],
): { stdout: string; stderr: string } {
	const result = runWrangler(argumentsList);
	if (result.status !== 0)
		throw new Error(
			`wrangler ${argumentsList.join(" ")} failed: ${result.stderr || result.stdout}`,
		);
	return result;
}

function parseJsonOutput<T>(
	result: { stdout: string },
	description: string,
): T {
	try {
		return JSON.parse(result.stdout) as T;
	} catch (error) {
		throw new Error(
			`Could not parse ${description}: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
}

type ListedDatabase = { name?: unknown; uuid?: unknown };

function listedDatabaseId(stdout: string, name: string): string | null {
	const databases = parseJsonOutput<unknown>(
		{ stdout },
		"Cloudflare D1 list output",
	);
	if (!Array.isArray(databases))
		throw new Error("D1 list output is not an array");
	const database = databases.find(
		(entry): entry is ListedDatabase =>
			typeof entry === "object" &&
			entry !== null &&
			(entry as ListedDatabase).name === name,
	);
	return typeof database?.uuid === "string" ? database.uuid : null;
}

export function ensurePreviewDatabase(
	prNumber: number,
	runWrangler: PreviewRunWrangler,
): string {
	const name = previewEnvironmentName(prNumber);
	const firstList = runChecked(runWrangler, ["d1", "list", "--json"]);
	const existingId = listedDatabaseId(firstList.stdout, name);
	if (existingId) return existingId;
	runChecked(runWrangler, ["d1", "create", name]);
	const secondList = runChecked(runWrangler, ["d1", "list", "--json"]);
	const createdId = listedDatabaseId(secondList.stdout, name);
	if (!createdId)
		throw new Error(`D1 database ${name} was not found after creation`);
	return createdId;
}

type WranglerConfig = Record<string, unknown> & {
	compatibility_date: string;
	env?: Record<string, Record<string, unknown>>;
};

export function renderPreviewConfig(input: {
	prNumber: number;
	configText: string;
	databaseId: string;
}): string {
	const name = previewEnvironmentName(input.prNumber);
	const source = parse(input.configText) as unknown as WranglerConfig;
	const staging = source.env?.staging;
	if (!staging) throw new Error("wrangler.toml has no staging environment");
	const d1Databases = staging.d1_databases;
	const r2Buckets = staging.r2_buckets;
	if (!Array.isArray(d1Databases) || !Array.isArray(r2Buckets))
		throw new Error("Staging D1 and R2 bindings are required");
	const sourceAssets = staging.assets;
	if (!sourceAssets || typeof sourceAssets !== "object")
		throw new Error("Staging assets are required");
	return stringify({
		name,
		main: "../src/worker/index.ts",
		compatibility_date: source.compatibility_date,
		...(staging.vars ? { vars: staging.vars } : {}),
		...(staging.ratelimits ? { ratelimits: staging.ratelimits } : {}),
		assets: { ...sourceAssets, directory: "../dist" },
		d1_databases: [
			{
				binding: "DB",
				database_name: name,
				database_id: input.databaseId,
				migrations_dir: "../migrations",
			},
		],
		r2_buckets: r2Buckets,
	});
}

type WranglerJsonResult = { results?: unknown };

function queryResults(stdout: string, description: string): unknown[] {
	const response = parseJsonOutput<unknown>({ stdout }, description);
	if (!Array.isArray(response) || response.length === 0)
		throw new Error(`${description} has no result envelope`);
	const results = (response[0] as WranglerJsonResult | null)?.results;
	if (!Array.isArray(results))
		throw new Error(`${description} has no results array`);
	return results;
}

function quoteIdentifier(identifier: string): string {
	if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(identifier))
		throw new Error(`Invalid SQL identifier: ${identifier}`);
	return identifier;
}

export function readAccountTables(
	runWrangler: PreviewRunWrangler,
	input: { sourceConfigPath: string; targetConfigPath: string },
): AccountTable[] {
	const sourceArgs = [
		"d1",
		"execute",
		"DB",
		"--remote",
		"--json",
		"--config",
		input.sourceConfigPath,
		"--env",
		"staging",
	];
	const targetArgs = [
		"d1",
		"execute",
		"DB",
		"--remote",
		"--json",
		"--config",
		input.targetConfigPath,
	];
	const sourceTableRows = queryResults(
		runChecked(runWrangler, [
			...sourceArgs,
			"--command",
			"SELECT name FROM sqlite_master WHERE type = 'table'",
		]).stdout,
		"source table list",
	);
	const sourceTables = new Set(
		sourceTableRows.flatMap((row) =>
			typeof row === "object" &&
			row !== null &&
			typeof (row as { name?: unknown }).name === "string"
				? [(row as { name: string }).name]
				: [],
		),
	);
	const tables: AccountTable[] = [];
	for (const table of ACCOUNT_TABLES) {
		if (!sourceTables.has(table)) continue;
		const rows = queryResults(
			runChecked(runWrangler, [
				...sourceArgs,
				"--command",
				`SELECT * FROM ${quoteIdentifier(table)}`,
			]).stdout,
			`source ${table} rows`,
		).filter(
			(row): row is Record<string, string | number | null> =>
				typeof row === "object" && row !== null && !Array.isArray(row),
		);
		if (rows.length === 0) continue;
		const targetColumns = queryResults(
			runChecked(runWrangler, [
				...targetArgs,
				"--command",
				`PRAGMA table_info(${quoteIdentifier(table)})`,
			]).stdout,
			`target ${table} columns`,
		).flatMap((column) =>
			typeof column === "object" &&
			column !== null &&
			typeof (column as { name?: unknown }).name === "string"
				? [(column as { name: string }).name]
				: [],
		);
		if (targetColumns.length > 0) tables.push({ table, targetColumns, rows });
	}
	return tables;
}

function sqlValue(value: string | number | null): string {
	if (value === null) return "NULL";
	if (typeof value === "number") return String(value);
	return `'${value.replaceAll("'", "''")}'`;
}

export function buildAccountSeedSql(tables: AccountTable[]): string {
	const statements = ["PRAGMA defer_foreign_keys = true;"];
	for (const table of tables) {
		const safeTable = quoteIdentifier(table.table);
		for (const row of table.rows) {
			const columns = table.targetColumns.filter((column) =>
				Object.hasOwn(row, column),
			);
			if (columns.length === 0) continue;
			statements.push(
				`INSERT INTO ${safeTable} (${columns.join(", ")}) VALUES (${columns.map((column) => sqlValue(row[column] as string | number | null)).join(", ")}) ON CONFLICT DO NOTHING;`,
			);
		}
	}
	return statements.join("\n");
}

export function deletePreviewEnvironment(
	prNumber: number,
	runWrangler: PreviewRunWrangler,
): void {
	const name = previewEnvironmentName(prNumber);
	const workerDelete = runWrangler(["delete", "--name", name, "--force"]);
	if (
		workerDelete.status !== 0 &&
		!`${workerDelete.stdout}\n${workerDelete.stderr}`.includes("[code: 10007]")
	)
		throw new Error(
			`Worker deletion failed: ${workerDelete.stderr || workerDelete.stdout}`,
		);
	const databaseList = runChecked(runWrangler, ["d1", "list", "--json"]);
	if (listedDatabaseId(databaseList.stdout, name))
		runChecked(runWrangler, ["d1", "delete", name, "-y"]);
}
