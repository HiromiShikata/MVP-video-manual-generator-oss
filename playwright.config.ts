import { defineConfig, devices } from "@playwright/test";

const port = 8787;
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
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
	webServer: {
		command: "bash scripts/e2e/start-local-worker.sh",
		url: `${baseURL}/api/health`,
		reuseExistingServer: false,
		timeout: 180_000,
	},
});
