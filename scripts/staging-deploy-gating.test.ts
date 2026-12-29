import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { type State, evaluateExpression } from "./github-actions-expression";

type Step = Record<string, unknown>;
type Job = { if?: unknown; steps?: Step[] };
type Workflow = { jobs: Record<string, Job> };

const workflowsDirectory = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../.github/workflows",
);

const readWorkflow = (fileName: string): Workflow =>
	YAML.parse(
		readFileSync(path.join(workflowsDirectory, fileName), "utf8"),
	) as Workflow;

function flattenSteps(steps: Step[]): Step[] {
	return steps.flatMap((step) =>
		Array.isArray(step.parallel) ? (step.parallel as Step[]) : [step],
	);
}

function stepNamed(workflow: Workflow, jobId: string, stepName: string): Step {
	const steps = flattenSteps(workflow.jobs[jobId].steps ?? []);
	const step = steps.find((candidate) => candidate.name === stepName);
	if (step === undefined)
		throw new Error(`Missing step ${stepName} in ${jobId}`);
	return step;
}

function stepWithId(workflow: Workflow, jobId: string, stepId: string): Step {
	const steps = flattenSteps(workflow.jobs[jobId].steps ?? []);
	const step = steps.find((candidate) => candidate.id === stepId);
	if (step === undefined) throw new Error(`Missing step ${stepId} in ${jobId}`);
	return step;
}

// The state a pull request run reads in the conditions these workflows define.
// `credentialsPresent` is the output of the credential check that gates the
// staging processes: "true" when the Cloudflare secrets are set, "false" when not.
const pullRequestRunWith = (
	variables: State,
	credentialsPresent: string,
): State => {
	const credentialCheckOutputs = { outputs: { present: credentialsPresent } };
	return {
		github: { event_name: "pull_request", base_ref: "main" },
		success: true,
		cancelled: false,
		vars: variables,
		needs: { "staging-credentials": credentialCheckOutputs },
		steps: {
			"storybook-build": { outcome: "success" },
			preview: { outputs: { storybook: "true" } },
			"staging-credentials": credentialCheckOutputs,
		},
	};
};

// A missing condition runs the job or step, as the runner does.
const runsWith = (
	condition: unknown,
	variables: State,
	credentialsPresent = "true",
): boolean =>
	condition === undefined
		? true
		: Boolean(
				evaluateExpression(
					String(condition),
					pullRequestRunWith(variables, credentialsPresent),
				),
			);

// Runs a credential check step's own script with the given secrets and returns
// the lines it writes to GITHUB_OUTPUT.
const runCredentialCheck = (
	step: Step,
	secrets: { token: string; accountId: string },
): string => {
	const directory = mkdtempSync(path.join(tmpdir(), "credential-check-"));
	const outputFile = path.join(directory, "github-output");
	try {
		execFileSync("bash", ["-c", String(step.run)], {
			env: {
				PATH: process.env.PATH ?? "",
				GITHUB_OUTPUT: outputFile,
				CLOUDFLARE_API_TOKEN: secrets.token,
				CLOUDFLARE_ACCOUNT_ID: secrets.accountId,
			},
			stdio: ["ignore", "ignore", "ignore"],
		});
		return readFileSync(outputFile, "utf8");
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

const stagingEnabled: State = { STAGING_DEPLOY_ENABLED: "true" };

describe("the credential check reports whether the Cloudflare secrets are set", () => {
	it.each([
		{
			name: "both secrets set",
			token: "token",
			accountId: "account",
			present: "true",
		},
		{
			name: "token missing",
			token: "",
			accountId: "account",
			present: "false",
		},
		{
			name: "account ID missing",
			token: "token",
			accountId: "",
			present: "false",
		},
		{ name: "both missing", token: "", accountId: "", present: "false" },
	])("writes present=$present when $name", ({ token, accountId, present }) => {
		const deployCheck = stepWithId(
			readWorkflow("deploy-staging.yml"),
			"staging-credentials",
			"check",
		);
		const cleanupCheck = stepWithId(
			readWorkflow("cleanup-staging.yml"),
			"staging-credentials",
			"check",
		);
		const storybookCheck = stepWithId(
			readWorkflow("ci.yml"),
			"ci",
			"staging-credentials",
		);

		for (const check of [deployCheck, cleanupCheck, storybookCheck])
			expect(runCredentialCheck(check, { token, accountId })).toBe(
				`present=${present}\n`,
			);
	});
});

describe("staging processes run only when the STAGING_DEPLOY_ENABLED repository variable is true and the Cloudflare secrets are set", () => {
	it("runs the staging deploy job when the variable is true and the secrets are set, and skips it otherwise", () => {
		const job = readWorkflow("deploy-staging.yml").jobs.deploy;

		expect(runsWith(job.if, stagingEnabled, "true")).toBe(true);
		expect(runsWith(job.if, {}, "true")).toBe(false);
		expect(runsWith(job.if, { STAGING_DEPLOY_ENABLED: "false" }, "true")).toBe(
			false,
		);
		expect(runsWith(job.if, stagingEnabled, "false")).toBe(false);
	});

	it("runs the staging cleanup job when the variable is true and the secrets are set, and skips it otherwise", () => {
		const job = readWorkflow("cleanup-staging.yml").jobs.cleanup;

		expect(runsWith(job.if, stagingEnabled, "true")).toBe(true);
		expect(runsWith(job.if, {}, "true")).toBe(false);
		expect(runsWith(job.if, stagingEnabled, "false")).toBe(false);
	});

	it("publishes the Storybook preview when the variable is true and the secrets are set, and skips it otherwise", () => {
		const publication = stepNamed(
			readWorkflow("ci.yml"),
			"ci",
			"Deploy Storybook preview",
		);

		expect(runsWith(publication.if, stagingEnabled, "true")).toBe(true);
		expect(runsWith(publication.if, {}, "true")).toBe(false);
		expect(runsWith(publication.if, stagingEnabled, "false")).toBe(false);
	});
});

describe("checks that do not need the variable run the same way with or without it", () => {
	it.each(["Lint", "Typecheck", "Contract", "Storybook build", "Test"])(
		"runs the ci.yml step %s the same way whether or not the variable is set",
		(stepName) => {
			const step = stepNamed(readWorkflow("ci.yml"), "ci", stepName);

			expect(runsWith(step.if, stagingEnabled)).toBe(runsWith(step.if, {}));
		},
	);

	it("runs the ci job the same way whether or not the variable is set", () => {
		const job = readWorkflow("ci.yml").jobs.ci;

		expect(runsWith(job.if, stagingEnabled)).toBe(runsWith(job.if, {}));
	});

	it("runs every e2e.yml job the same way whether or not the variable is set", () => {
		const workflow = readWorkflow("e2e.yml");

		for (const job of Object.values(workflow.jobs))
			expect(runsWith(job.if, stagingEnabled)).toBe(runsWith(job.if, {}));
	});
});
