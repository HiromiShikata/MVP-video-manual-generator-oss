import { spawnSync } from "node:child_process";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import {
	renderStorybookPreviewConfig,
	storybookPreviewWorkerName,
} from "./render-preview-config";

const renderPreviewConfigPath = path.resolve(
	process.cwd(),
	"scripts/storybook/render-preview-config.ts",
);

const validWorkerNameCases = [
	{ prNumber: 1, expectedWorkerName: "mvp-vmg-storybook-pr1" },
	{ prNumber: 17, expectedWorkerName: "mvp-vmg-storybook-pr17" },
	{ prNumber: 999, expectedWorkerName: "mvp-vmg-storybook-pr999" },
];

const invalidWorkerNameCases = [0, -1, 1.5, Number.NaN];

describe("storybookPreviewWorkerName", () => {
	it.each(validWorkerNameCases)(
		"returns the preview Worker name for PR $prNumber",
		({ prNumber, expectedWorkerName }) => {
			const workerName = storybookPreviewWorkerName(prNumber);

			expect(workerName).toBe(expectedWorkerName);
			expect(workerName).not.toBe("mvp-video-manual-generator");
			expect(workerName).not.toBe("mvp-video-manual-generator-staging");
		},
	);

	it.each(invalidWorkerNameCases)(
		"throws for invalid PR number %s",
		(prNumber) => {
			expect(() => storybookPreviewWorkerName(prNumber)).toThrow(Error);
		},
	);
});

describe("renderStorybookPreviewConfig", () => {
	it.each(validWorkerNameCases.slice(0, 2))(
		"renders an assets-only Wrangler config for PR $prNumber",
		({ prNumber, expectedWorkerName }) => {
			const assetsDirectory = `storybook-static/pr-${prNumber}`;
			const config = parse(
				renderStorybookPreviewConfig({ prNumber, assetsDirectory }),
			) as Record<string, unknown>;

			expect(config.name).toBe(expectedWorkerName);
			expect(config).not.toHaveProperty("main");
			expect(config.assets).toEqual({ directory: assetsDirectory });
			expect(config).not.toHaveProperty("d1_databases");
			expect(config).not.toHaveProperty("r2_buckets");
			expect(config).not.toHaveProperty("vars");
			expect(config).not.toHaveProperty("env");
		},
	);
});

describe("render-preview-config CLI", () => {
	it("prints the parsed config for a valid PR number", () => {
		const result = spawnSync(
			process.execPath,
			["--import", "tsx", renderPreviewConfigPath, "17", "storybook-static"],
			{ encoding: "utf8" },
		);
		const config = parse(result.stdout) as Record<string, unknown>;

		expect(result.status).toBe(0);
		expect(config.name).toBe("mvp-vmg-storybook-pr17");
		expect(config.assets).toEqual({ directory: "storybook-static" });
	});

	it("exits with status 1 for an invalid PR number", () => {
		const result = spawnSync(
			process.execPath,
			["--import", "tsx", renderPreviewConfigPath, "0", "storybook-static"],
			{ encoding: "utf8" },
		);

		expect(result.status).toBe(1);
		expect(result.stderr).toContain("0");
	});
});
