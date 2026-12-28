import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseEnvironmentName } from "./deploy-config";
import { renderEnsuredConfig } from "./ensure-resources-core";

function runWrangler(argumentsList: string[]): { stdout: string } {
	const result = spawnSync("pnpm", ["exec", "wrangler", ...argumentsList], {
		encoding: "utf8",
	});
	const stdout = result.stdout ?? "";
	const stderr = result.stderr ?? "";
	if (result.status !== 0) {
		process.stderr.write(stderr);
		process.exit(result.status ?? 1);
	}
	return { stdout };
}

async function main(): Promise<void> {
	const environmentName = parseEnvironmentName(process.argv[2] ?? "");
	const configText = await readFile(resolve("wrangler.toml"), "utf8");
	const renderedConfig = renderEnsuredConfig(
		environmentName,
		configText,
		runWrangler,
	);
	const renderedPath = resolve(
		".wrangler-generated",
		`wrangler.${environmentName}.toml`,
	);
	await mkdir(dirname(renderedPath), { recursive: true });
	await writeFile(renderedPath, renderedConfig, "utf8");
	process.stdout.write(`${renderedPath}\n`);
}

main().catch((error: unknown) => {
	process.stderr.write(
		`${error instanceof Error ? error.message : String(error)}\n`,
	);
	process.exit(1);
});
