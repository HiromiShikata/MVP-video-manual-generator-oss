import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { describe, expect, it } from "vitest";

type State = Record<string, unknown>;

function propertyValue(state: State, expression: string): unknown {
	const parts = expression.split(".");
	let value: unknown = state;
	for (const part of parts) {
		if (typeof value !== "object" || value === null) return "";
		value = (value as Record<string, unknown>)[part];
		if (value === undefined) return "";
	}
	return value;
}

function tokenize(expression: string): string[] {
	const tokens: string[] = [];
	let index = 0;
	while (index < expression.length) {
		if (/\s/.test(expression[index])) {
			index += 1;
			continue;
		}
		if (expression.startsWith("&&", index) || expression.startsWith("||", index) || expression.startsWith("==", index) || expression.startsWith("!=", index)) {
			tokens.push(expression.slice(index, index + 2));
			index += 2;
			continue;
		}
		if ("()!,".includes(expression[index])) {
			tokens.push(expression[index]);
			index += 1;
			continue;
		}
		if (expression[index] === "'") {
			const end = expression.indexOf("'", index + 1);
			tokens.push(expression.slice(index, end + 1));
			index = end + 1;
			continue;
		}
		const match = /^[A-Za-z_][A-Za-z0-9_.-]*/.exec(expression.slice(index));
		if (!match) throw new Error(`Unexpected token at ${index}`);
		tokens.push(match[0]);
		index += match[0].length;
	}
	return tokens;
}

function evaluateExpression(
	expression: string,
	state: State,
	applyImplicitSuccess = true,
): unknown {
	const tokens = tokenize(expression.replace(/^\s*\$\{\{\s*|\s*\}\}\s*$/g, ""));
	let index = 0;
	let hasStatusFunction = false;
	const parsePrimary = (): unknown => {
		const token = tokens[index++];
		if (token === "(") {
			const value = parseOr();
			if (tokens[index++] !== ")") throw new Error("Unclosed expression");
			return value;
		}
		if (token === "true") return true;
		if (token === "false") return false;
		if (token?.startsWith("'")) return token.slice(1, -1);
		if (token === "cancelled") {
			hasStatusFunction = true;
			if (tokens[index++] !== "(") throw new Error("Expected cancelled()");
			if (tokens[index++] !== ")") throw new Error("Expected cancelled()");
			return state.cancelled === true;
		}
		if (token === "format") {
			if (tokens[index++] !== "(") throw new Error("Expected format()");
			const template = parsePrimary() as string;
			const values: unknown[] = [];
			while (tokens[index] !== ")") {
				if (tokens[index] === ",") index += 1;
				values.push(parsePrimary());
			}
			index += 1;
			return template.replace(/\{(\d+)\}/g, (_, position: string) => String(values[Number(position)] ?? ""));
		}
		return propertyValue(state, token ?? "");
	};
	const parseUnary = (): unknown => {
		if (tokens[index] === "!") {
			index += 1;
			return !parseUnary();
		}
		return parsePrimary();
	};
	const parseEquality = (): unknown => {
		let value = parseUnary();
		while (tokens[index] === "==" || tokens[index] === "!=") {
			const operator = tokens[index++];
			const right = parseUnary();
			value = operator === "==" ? value === right : value !== right;
		}
		return value;
	};
	const parseAnd = (): unknown => {
		let value = parseEquality();
		while (tokens[index] === "&&") {
			index += 1;
			const right = parseEquality();
			value = Boolean(value) ? right : value;
		}
		return value;
	};
	function parseOr(): unknown {
		let value = parseAnd();
		while (tokens[index] === "||") {
			index += 1;
			const right = parseAnd();
			value = Boolean(value) ? value : right;
		}
		return value;
	}
	const result = parseOr();
	return hasStatusFunction || !applyImplicitSuccess
		? result
		: Boolean(state.success ?? true) && Boolean(result);
}

const workflowPath = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../.github/workflows/ci.yml",
);
const workflow = YAML.parse(readFileSync(workflowPath, "utf8")) as {
	jobs: { ci: { steps: Array<Record<string, unknown>> } };
};

function stepCondition(stepId: string): string {
	const steps = workflow.jobs.ci.steps.flatMap((candidate) =>
		Array.isArray(candidate.parallel) ? candidate.parallel : [candidate],
	);
	const step = steps.find((candidate) => candidate.id === stepId);
	if (typeof step?.if !== "string") throw new Error(`Missing condition for ${stepId}`);
	return step.if;
}

function evaluateStep(stepId: string, state: State): boolean {
	return Boolean(evaluateExpression(stepCondition(stepId), state));
}

const pullRequest = {
	github: {
		event_name: "pull_request",
		base_ref: "main",
		ref: "refs/pull/42/merge",
		workflow: "CI",
		pull_request: { number: 42 },
		event: { pull_request: { number: 42 } },
	},
};

function stateWith(overrides: State = {}): State {
	const {
		preview,
		install,
		"storybook-build": storybookBuild,
		steps: stepOverrides,
		...stateOverrides
	} = overrides;
	return {
		...pullRequest,
		steps: {
			scope: { outputs: { code: "false" } },
			preview: { outputs: { staging: "true", storybook: "true" } },
			install: { outcome: "success" },
			"storybook-build": { outcome: "success" },
			cloudflare: { outputs: { mode: "deploy" } },
			...(stepOverrides as Record<string, unknown>),
			...(preview ? { preview } : {}),
			...(install ? { install } : {}),
			...(storybookBuild ? { "storybook-build": storybookBuild } : {}),
		},
		success: true,
		cancelled: false,
		...stateOverrides,
	};
}

describe("ci workflow conditions", () => {
	it("lets a failed check leave the Storybook preview eligible", () => {
		const state = stateWith({ success: false });
		expect(evaluateStep("storybook-preview", state)).toBe(true);
	});

	it("stops the Storybook preview after cancellation", () => {
		const state = stateWith({ cancelled: true });
		expect(evaluateStep("storybook-preview", state)).toBe(false);
	});

	it("skips install and Storybook build for docs-only changes", () => {
		const state = stateWith({ preview: { outputs: {} } });
		expect(evaluateStep("install", state)).toBe(false);
		expect(evaluateStep("storybook-build", state)).toBe(false);
	});

	it("does not deploy for a non-main base pull request or a push to main", () => {
		expect(evaluateStep("preview", stateWith())).toBe(true);
		const nonMainBase = stateWith({
			github: { ...pullRequest.github, base_ref: "develop" },
			preview: { outputs: {} },
		});
		expect(
			evaluateStep("preview", nonMainBase),
		).toBe(false);
		expect(evaluateStep("storybook-preview", nonMainBase)).toBe(false);
		const pushToMain = stateWith({
			github: { ...pullRequest.github, event_name: "push", ref: "refs/heads/main" },
			preview: { outputs: {} },
		});
		expect(
			evaluateStep("preview", pushToMain),
		).toBe(false);
		expect(evaluateStep("storybook-preview", pushToMain)).toBe(false);
	});

	it("skips the Storybook preview deploy when Cloudflare credentials are absent", () => {
		const state = stateWith({ steps: { cloudflare: { outputs: { mode: "skip" } } } });
		expect(evaluateStep("storybook-preview", state)).toBe(false);
	});

	it("stops the Storybook preview after its prerequisite fails", () => {
		expect(evaluateStep("storybook-preview", stateWith({ "storybook-build": { outcome: "failure" } }))).toBe(false);
	});

	it("keeps install and Storybook build running after an earlier check fails", () => {
		const state = stateWith({ success: false });
		expect(evaluateStep("install", state)).toBe(true);
		expect(evaluateStep("storybook-build", state)).toBe(true);
	});

});
