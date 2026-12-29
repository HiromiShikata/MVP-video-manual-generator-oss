import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import YAML from "yaml";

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

const stagingGate = "vars.STAGING_DEPLOY_ENABLED == 'true'";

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

describe("staging processes are gated on the STAGING_DEPLOY_ENABLED repository variable", () => {
	it("gates the staging deploy job on vars.STAGING_DEPLOY_ENABLED", () => {
		const workflow = readWorkflow("deploy-staging.yml");

		expect(workflow.jobs.deploy.if).toBe(stagingGate);
	});

	it("gates the staging cleanup job on vars.STAGING_DEPLOY_ENABLED", () => {
		const workflow = readWorkflow("cleanup-staging.yml");

		expect(workflow.jobs.cleanup.if).toBe(stagingGate);
	});

	it("gates the screen-part publication step in ci.yml on vars.STAGING_DEPLOY_ENABLED", () => {
		const workflow = readWorkflow("ci.yml");
		const publication = stepNamed(workflow, "ci", "Deploy Storybook preview");

		expect(String(publication.if)).toContain(stagingGate);
	});
});

describe("checks that run without the variable are not gated on it", () => {
	it.each(["Lint", "Typecheck", "Contract", "Storybook build", "Test"])(
		"keeps the ci.yml step %s free of the STAGING_DEPLOY_ENABLED gate",
		(stepName) => {
			const workflow = readWorkflow("ci.yml");
			const step = stepNamed(workflow, "ci", stepName);

			expect(JSON.stringify(step.if ?? "")).not.toContain(
				"STAGING_DEPLOY_ENABLED",
			);
		},
	);

	it("keeps the ci job free of the STAGING_DEPLOY_ENABLED gate", () => {
		const workflow = readWorkflow("ci.yml");

		expect(JSON.stringify(workflow.jobs.ci.if ?? "")).not.toContain(
			"STAGING_DEPLOY_ENABLED",
		);
	});

	it("keeps every e2e.yml job free of the STAGING_DEPLOY_ENABLED gate", () => {
		const workflow = readWorkflow("e2e.yml");

		for (const job of Object.values(workflow.jobs)) {
			expect(JSON.stringify(job.if ?? "")).not.toContain(
				"STAGING_DEPLOY_ENABLED",
			);
		}
	});
});
