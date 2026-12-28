import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function storybookPreviewWorkerName(prNumber: number): string {
	if (!Number.isInteger(prNumber) || prNumber <= 0) {
		throw new Error(
			`Pull request number must be a positive integer: ${prNumber}`,
		);
	}

	return `mvp-vmg-storybook-pr${prNumber}`;
}

export function renderStorybookPreviewConfig(input: {
	prNumber: number;
	assetsDirectory: string;
}): string {
	const workerName = storybookPreviewWorkerName(input.prNumber);

	return [
		`name = ${JSON.stringify(workerName)}`,
		'compatibility_date = "2025-02-01"',
		"",
		"[assets]",
		`directory = ${JSON.stringify(input.assetsDirectory)}`,
		"",
	].join("\n");
}

function runCli(): void {
	const [, , prNumberArgument, assetsDirectory] = process.argv;

	try {
		if (prNumberArgument === undefined || assetsDirectory === undefined) {
			throw new Error(
				"Usage: render-preview-config.ts <prNumber> <assetsDirectory>",
			);
		}

		process.stdout.write(
			renderStorybookPreviewConfig({
				prNumber: Number(prNumberArgument),
				assetsDirectory,
			}),
		);
	} catch (error) {
		process.stderr.write(
			`${error instanceof Error ? error.message : String(error)}\n`,
		);
		process.exitCode = 1;
	}
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
	runCli();
}
