import { readFileSync } from "node:fs";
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

// The state a pull request run reads in the conditions these workflows define.
const pullRequestRunWith = (variables: State): State => ({
	github: { event_name: "pull_request", base_ref: "main" },
	success: true,
	cancelled: false,
	vars: variables,
	steps: {
		"storybook-build": { outcome: "success" },
		preview: { outputs: { storybook: "true" } },
	},
});

// A missing condition runs the job or step, as the runner does.
const runsWith = (condition: unknown, variables: State): boolean =>
	condition === undefined
		? true
		: Boolean(
				evaluateExpression(String(condition), pullRequestRunWith(variables)),
			);

const stagingEnabled: State = { STAGING_DEPLOY_ENABLED: "true" };

describe("staging processes run only when the STAGING_DEPLOY_ENABLED repository variable is true", () => {
	it("runs the staging deploy job when the variable is true and skips it when the variable is unset or false", () => {
		const job = readWorkflow("deploy-staging.yml").jobs.deploy;

		expect(runsWith(job.if, stagingEnabled)).toBe(true);
		expect(runsWith(job.if, {})).toBe(false);
		expect(runsWith(job.if, { STAGING_DEPLOY_ENABLED: "false" })).toBe(false);
	});

	it("runs the staging cleanup job when the variable is true and skips it when the variable is unset", () => {
		const job = readWorkflow("cleanup-staging.yml").jobs.cleanup;

		expect(runsWith(job.if, stagingEnabled)).toBe(true);
		expect(runsWith(job.if, {})).toBe(false);
	});

	it("publishes the Storybook preview when the variable is true and skips it when the variable is unset", () => {
		const publication = stepNamed(
			readWorkflow("ci.yml"),
			"ci",
			"Deploy Storybook preview",
		);

		expect(runsWith(publication.if, stagingEnabled)).toBe(true);
		expect(runsWith(publication.if, {})).toBe(false);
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
