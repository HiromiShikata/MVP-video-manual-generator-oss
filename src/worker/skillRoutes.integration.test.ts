import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { D1SkillDatabase } from "../adapter/d1/D1SkillDatabase";
import worker from "./index";

type Proxy = PlatformProxy<{ DB: D1SkillDatabase }>;
const persistDirectory = mkdtempSync(
	join(tmpdir(), "skill-routes-integration-"),
);
const migrationDirectory = join(process.cwd(), "migrations");
let proxy: Proxy;

const routes = [
	{ method: "GET", path: "/api/skills" },
	{
		method: "POST",
		path: "/api/skills",
		body: { skillName: "Invoice", workIds: [] },
	},
	{ method: "GET", path: "/api/skills/skill-1" },
	{ method: "POST", path: "/api/skills/skill-1/works", body: { workIds: [] } },
	{ method: "DELETE", path: "/api/skills/skill-1/works/work-1" },
	{
		method: "POST",
		path: "/api/skills/skill-1/assessments",
		body: {
			assessedUserId: "user-1",
			assessmentKind: "selfReport",
			skillLevel: 1,
			commentText: null,
		},
	},
	{
		method: "POST",
		path: "/api/skills/skill-1/sharing-requests",
		body: { recipientUserId: "user-2" },
	},
	{ method: "GET", path: "/api/users/user-1/skills" },
	{ method: "GET", path: "/api/skill-assessments/export" },
	{ method: "POST", path: "/api/manuals/manual-1/versions/1/readings" },
	{ method: "GET", path: "/api/manuals/manual-1/reading-status" },
	{ method: "GET", path: "/api/manual-reading-statuses" },
	{ method: "GET", path: "/api/manuals/manual-1/questions" },
	{
		method: "POST",
		path: "/api/manuals/manual-1/questions",
		body: { manualVersionNumber: 1, stepNumber: 1, questionText: "Where?" },
	},
	{
		method: "POST",
		path: "/api/manual-questions/question-1/answer",
		body: { answerText: "Here" },
	},
	{ method: "GET", path: "/api/manual-questions?status=unanswered" },
] as const;

const request = (route: (typeof routes)[number]) =>
	new Request(`https://example.test${route.path}`, {
		method: route.method,
		headers: !("body" in route)
			? undefined
			: { "content-type": "application/json" },
		body: !("body" in route) ? undefined : JSON.stringify(route.body),
	});

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1SkillDatabase }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	for (const migrationFile of readdirSync(migrationDirectory)
		.filter((fileName) => fileName.endsWith(".sql"))
		.sort()) {
		const sql = readFileSync(join(migrationDirectory, migrationFile), "utf8");
		for (const statement of sql
			.split(";")
			.map((part) => part.trim())
			.filter(Boolean))
			await proxy.env.DB.prepare(statement).bind().run();
	}
}, 120000);

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("skill map worker feature gate", () => {
	it.each(routes)(
		"returns 404 for $method $path while skill-map is off",
		async (route) => {
			const response = await worker.fetch(request(route), {
				DB: proxy.env.DB,
				FEATURE_FLAGS: "manual",
				viewerResolver: async () => null,
			});
			expect(response.status).toBe(404);
		},
	);
});

describe("skill map worker route authentication and JSON mapping", () => {
	it.each(routes)(
		"handles $method $path when skill-map is on",
		async (route) => {
			const response = await worker.fetch(request(route), {
				DB: proxy.env.DB,
				FEATURE_FLAGS: "skill-map",
				viewerResolver: async () => null,
			});
			expect(response.status).toBe(401);
			expect(await response.json()).toEqual({ error: "unauthorized" });
		},
	);

	it("rejects malformed JSON and wrong request types with 400", async () => {
		const response = await worker.fetch(
			new Request("https://example.test/api/skills", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: "{",
			}),
			{
				DB: proxy.env.DB,
				FEATURE_FLAGS: "skill-map",
				viewerResolver: async () => ({}) as never,
			},
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "badRequest" });
	});
});
