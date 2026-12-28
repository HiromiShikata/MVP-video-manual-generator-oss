import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import {
	type PreviewRunWrangler,
	buildAccountSeedSql,
	deletePreviewEnvironment,
	ensurePreviewDatabase,
	previewEnvironmentName,
	readAccountTables,
	renderPreviewConfig,
} from "./preview-environment-core";

const generatedDirectory = resolve(".wrangler-generated");
const previewConfigPath = resolve(generatedDirectory, "wrangler.preview.toml");

const runWrangler: PreviewRunWrangler = (argumentsList) => {
	const result = spawnSync("pnpm", ["exec", "wrangler", ...argumentsList], {
		encoding: "utf8",
	});
	return {
		status: result.status ?? 1,
		stdout: result.stdout ?? "",
		stderr: result.stderr ?? "",
	};
};

async function prepare(prNumber: number): Promise<void> {
	const databaseId = ensurePreviewDatabase(prNumber, runWrangler);
	const configText = await readFile(resolve("wrangler.toml"), "utf8");
	await mkdir(generatedDirectory, { recursive: true });
	await writeFile(
		previewConfigPath,
		renderPreviewConfig({ prNumber, configText, databaseId }),
		"utf8",
	);
	process.stdout.write(`${previewConfigPath}\n`);
}

async function seed(prNumber: number, sourceConfigPath: string): Promise<void> {
	const targetConfigPath = previewConfigPath;
	const tables = readAccountTables(runWrangler, {
		sourceConfigPath: resolve(sourceConfigPath),
		targetConfigPath,
	});
	const directory = await mkdtemp(resolve(tmpdir(), "mvp-vmg-seed-"));
	const seedPath = resolve(directory, "seed.sql");
	try {
		await writeFile(seedPath, buildAccountSeedSql(tables), "utf8");
		const result = runWrangler([
			"d1",
			"execute",
			"DB",
			"--remote",
			"--config",
			targetConfigPath,
			"--file",
			seedPath,
		]);
		if (result.status !== 0) throw new Error(result.stderr || result.stdout);
		process.stdout.write(
			`${previewEnvironmentName(prNumber)} accounts seeded\n`,
		);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}

async function main(): Promise<void> {
	const [command, rawPrNumber, sourceConfigPath] = process.argv.slice(2);
	const prNumber = Number(rawPrNumber);
	if (command === "prepare") return prepare(prNumber);
	if (command === "seed" && sourceConfigPath)
		return seed(prNumber, sourceConfigPath);
	if (command === "delete")
		return deletePreviewEnvironment(prNumber, runWrangler);
	throw new Error(
		"Usage: prepare <prNumber> | seed <prNumber> <sourceStagingConfigPath> | delete <prNumber>",
	);
}

main().catch((error: unknown) => {
	process.stderr.write(
		`${error instanceof Error ? error.message : String(error)}\n`,
	);
	process.exit(1);
});
