import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = fileURLToPath(
	new URL("./credentials-mode.sh", import.meta.url),
);
const temporaryDirectories: string[] = [];

type CredentialCase = {
	name: string;
	apiToken: string | undefined;
	accountId: string | undefined;
	expectedExitCode: number;
	expectedOutputFile: string;
	expectedStdout: string;
	expectedStderrPattern: RegExp | null;
};

const notice =
	"::notice::Cloudflare deployment skipped because the CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID repository secrets are not set.\n";

const cases: CredentialCase[] = [
	{
		name: "both secrets present selects deploy",
		apiToken: "token-value",
		accountId: "account-value",
		expectedExitCode: 0,
		expectedOutputFile: "mode=deploy\n",
		expectedStdout: "",
		expectedStderrPattern: null,
	},
	{
		name: "both secrets absent selects skip with a notice",
		apiToken: undefined,
		accountId: undefined,
		expectedExitCode: 0,
		expectedOutputFile: "mode=skip\n",
		expectedStdout: notice,
		expectedStderrPattern: null,
	},
	{
		name: "both secrets empty selects skip with a notice",
		apiToken: "",
		accountId: "",
		expectedExitCode: 0,
		expectedOutputFile: "mode=skip\n",
		expectedStdout: notice,
		expectedStderrPattern: null,
	},
	{
		name: "only the API token present fails without selecting a mode",
		apiToken: "token-value",
		accountId: undefined,
		expectedExitCode: 1,
		expectedOutputFile: "",
		expectedStdout: "",
		expectedStderrPattern:
			/CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID repository secrets are required/,
	},
	{
		name: "only the account ID present fails without selecting a mode",
		apiToken: "",
		accountId: "account-value",
		expectedExitCode: 1,
		expectedOutputFile: "",
		expectedStdout: "",
		expectedStderrPattern:
			/CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID repository secrets are required/,
	},
];

function runScript(
	outputFilePath: string,
	credentials: Pick<CredentialCase, "apiToken" | "accountId">,
) {
	const environment: NodeJS.ProcessEnv = { PATH: process.env.PATH };
	if (credentials.apiToken !== undefined) {
		environment.CLOUDFLARE_API_TOKEN = credentials.apiToken;
	}
	if (credentials.accountId !== undefined) {
		environment.CLOUDFLARE_ACCOUNT_ID = credentials.accountId;
	}
	return spawnSync("bash", [scriptPath, outputFilePath], {
		encoding: "utf8",
		env: environment,
	});
}

afterEach(() => {
	for (const directory of temporaryDirectories.splice(0)) {
		rmSync(directory, { recursive: true, force: true });
	}
});

describe("credentials-mode.sh", () => {
	it.each(cases)("$name", (testCase) => {
		const directory = mkdtempSync(path.join(tmpdir(), "credentials-mode-"));
		temporaryDirectories.push(directory);
		const outputFilePath = path.join(directory, "github-output");
		writeFileSync(outputFilePath, "");

		const result = runScript(outputFilePath, testCase);

		expect(result.status).toBe(testCase.expectedExitCode);
		expect(result.stdout).toBe(testCase.expectedStdout);
		expect(readFileSync(outputFilePath, "utf8")).toBe(
			testCase.expectedOutputFile,
		);
		if (testCase.expectedStderrPattern !== null) {
			expect(result.stderr).toMatch(testCase.expectedStderrPattern);
		}
	});

	it("exits 2 with usage when the output file argument is missing", () => {
		const result = spawnSync("bash", [scriptPath], {
			encoding: "utf8",
			env: { PATH: process.env.PATH },
		});

		expect(result.status).toBe(2);
		expect(result.stderr).toContain("usage:");
	});
});
