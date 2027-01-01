import { defineConfig, devices } from "@playwright/test";
import { extendFeatureFlags } from "./scripts/e2e/extend-feature-flags";
import { ownerStorageStatePath } from "./src/e2e/loginFixture";

process.env.E2E_FEATURE_FLAGS = extendFeatureFlags(
	process.env.E2E_FEATURE_FLAGS,
);

const port = Number(process.env.E2E_WORKER_PORT ?? 8787);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
	testDir: "src",
	testMatch: "**/*.e2e.spec.ts",
	fullyParallel: false,
	workers: 1,
	retries: 0,
	expect: { timeout: 3_000 },
	reporter: process.env.CI ? [["github"], ["list"]] : "list",
	use: {
		baseURL,
		trace: "retain-on-failure",
		screenshot: "only-on-failure",
	},
	projects: [
		{ name: "setup", testMatch: /ownerSignIn\.setup\.ts$/ },
		{
			name: "chromium",
			testIgnore: /ownerSignIn\.setup\.ts$/,
			dependencies: ["setup"],
			use: {
				...devices["Desktop Chrome"],
				storageState: ownerStorageStatePath,
			},
		},
	],
	webServer: {
		command: "bash scripts/e2e/start-local-worker.sh",
		url: `${baseURL}/api/health`,
		reuseExistingServer: false,
		timeout: 180_000,
	},
});
