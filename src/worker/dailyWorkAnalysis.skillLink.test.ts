import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeD1Database } from "../adapter/d1/fakeD1Database";
import type { Skill, SkillWork } from "../domain/skill/Skill";
import type { WorkAnalysisSnapshot } from "../usecase/workAnalysis/workAnalysisPorts";
import { runDailyWorkAnalysis } from "./dailyWorkAnalysis";

const savedSnapshots = vi.hoisted(() => [] as WorkAnalysisSnapshot[]);
const skillQueries = vi.hoisted(() => [] as string[]);
const skillDefinitions = vi.hoisted(() => new Map<string, Skill[]>());
const skillWorks = vi.hoisted(() => new Map<string, SkillWork[]>());
const skillFailures = vi.hoisted(() => new Set<string>());

vi.mock("../adapter/d1/D1WorkAnalysisRepository", () => ({
	D1WorkAnalysisRepository: class {
		async saveWorkAnalysisSnapshot(snapshot: WorkAnalysisSnapshot) {
			savedSnapshots.push(snapshot);
		}
	},
}));

vi.mock("../adapter/d1/D1SkillRepository", () => ({
	D1SkillRepository: class {
		async listSkills(input: { tenantId: string }) {
			skillQueries.push(`listSkills:${input.tenantId}`);
			if (skillFailures.has(input.tenantId))
				throw new Error(`skill lookup failed for ${input.tenantId}`);
			return skillDefinitions.get(input.tenantId) ?? [];
		}
		async listSkillWorks(input: { tenantId: string; skillId: string }) {
			skillQueries.push(`listSkillWorks:${input.tenantId}:${input.skillId}`);
			return skillWorks.get(`${input.tenantId}:${input.skillId}`) ?? [];
		}
		async listSkillWorksByTenant(input: { tenantId: string }) {
			skillQueries.push(`listSkillWorksByTenant:${input.tenantId}`);
			return [...skillWorks.entries()]
				.filter(([key]) => key.startsWith(`${input.tenantId}:`))
				.flatMap(([, works]) => works);
		}
		async saveSkillWorks(input: { tenantId: string; skillWorks: SkillWork[] }) {
			skillQueries.push(`saveSkillWorks:${input.tenantId}`);
			skillWorks.set(
				`${input.tenantId}:${input.skillWorks[0]?.skillId}`,
				input.skillWorks,
			);
		}
	},
}));

const scheduledTime = Date.parse("2026-12-23T20:00:00Z");
const recordings = [
	{
		recording_id: "recording-1",
		recorder_user_id: "user-aurora",
		started_at: "2026-12-20T20:00:00Z",
		stopped_at: "2026-12-20T21:00:00Z",
		recording_status: "saved",
		interrupted: 0,
	},
	{
		recording_id: "recording-2",
		recorder_user_id: "user-aurora",
		started_at: "2026-12-21T20:00:00Z",
		stopped_at: "2026-12-21T21:00:00Z",
		recording_status: "saved",
		interrupted: 0,
	},
	{
		recording_id: "recording-3",
		recorder_user_id: "user-aurora",
		started_at: "2026-12-22T20:00:00Z",
		stopped_at: "2026-12-22T21:00:00Z",
		recording_status: "saved",
		interrupted: 0,
	},
];

const createDatabase = (workName: string) =>
	fakeD1Database({
		"SELECT tenant_id, tenant_name FROM tenants ORDER BY tenant_name": [
			{ tenant_id: "tenant-aurora", tenant_name: "Aurora" },
		],
		"SELECT * FROM users WHERE tenant_id = ?": [
			{
				user_id: "user-aurora",
				tenant_id: "tenant-aurora",
				display_name: "Mina Example",
				login_email: "mina@example.test",
				account_status: "active",
			},
		],
		"SELECT recording_id, recorder_user_id, started_at, stopped_at, recording_status, interrupted FROM recordings WHERE recorder_user_id IN (?)":
			recordings,
		"SELECT work_id, work_name FROM works WHERE work_analysis_id = ?": [
			{ work_id: "analysis-aurora:work:1", work_name: workName },
		],
	});

const createBucket = () => ({
	list: async ({ prefix }: { prefix: string }) => ({
		objects: prefix.includes("/audio/")
			? [{ key: `${prefix}000001.webm` }]
			: [],
		truncated: false,
	}),
	get: async () => ({ arrayBuffer: async () => new Uint8Array([1]).buffer }),
});

const createEnvironment = (
	database: ReturnType<typeof createDatabase>,
	flags?: string,
) => ({
	DB: database,
	RECORDINGS: createBucket(),
	OPENAI_API_KEY: "test-key",
	FEATURE_FLAGS: flags,
});

const skill = (skillName: string): Skill => ({
	skillId: "skill-aurora" as never,
	tenantId: "tenant-aurora" as never,
	skillName,
	createdByUserId: "user-aurora" as never,
	createdAt: "2026-12-20T00:00:00.000Z" as never,
});

describe("daily skill auto-link hook", () => {
	beforeEach(() => {
		savedSnapshots.length = 0;
		skillQueries.length = 0;
		skillDefinitions.clear();
		skillWorks.clear();
		skillFailures.clear();
		vi.restoreAllMocks();
		vi.stubGlobal("crypto", { randomUUID: vi.fn(() => "analysis-aurora") });
		vi.stubGlobal(
			"fetch",
			vi.fn(async (input: RequestInfo | URL) => {
				if (String(input).endsWith("/audio/transcriptions"))
					return Response.json({ text: "transcript" });
				return Response.json({
					output: [
						{
							content: [
								{
									type: "output_text",
									text: JSON.stringify({
										works: [
											{
												workName: "Invoice",
												occurrences: [
													{
														recordingId: "recording-3",
														startOffsetSeconds: 0,
														endOffsetSeconds: 60,
													},
												],
											},
										],
									}),
								},
							],
						},
					],
				});
			}),
		);
	});

	it.each([
		{ caseName: "trims ASCII spaces", workName: "  Invoice  ", expected: true },
		{
			caseName: "normalizes full-width letters",
			workName: "　Ｉｎｖｏｉｃｅ　",
			expected: true,
		},
		{ caseName: "does not fold case", workName: "invoice", expected: false },
	])(
		"links names when the domain rule says $caseName",
		async ({ workName, expected }) => {
			skillDefinitions.set("tenant-aurora", [skill("Invoice")]);

			await runDailyWorkAnalysis(
				createEnvironment(createDatabase(workName), "skill-map") as never,
				scheduledTime,
			);

			expect(
				skillWorks
					.get("tenant-aurora:skill-aurora")
					?.map((work) => work.workId),
			).toEqual(expected ? ["analysis-aurora:work:1"] : undefined);
		},
	);

	it("links a matching work when the skill-map flag is enabled", async () => {
		skillDefinitions.set("tenant-aurora", [skill("Invoice")]);

		await runDailyWorkAnalysis(
			createEnvironment(createDatabase("Invoice"), "skill-map") as never,
			scheduledTime,
		);

		expect(skillWorks.get("tenant-aurora:skill-aurora")).toEqual([
			{
				skillId: "skill-aurora" as never,
				workId: "analysis-aurora:work:1",
				linkStatus: "linked",
			},
		]);
	});

	it("reads tenant works once regardless of the number of skills", async () => {
		const workReadQuery =
			"SELECT works.work_id, works.work_name, works.daily_time_spent_seconds, work_analyses.analyzed_at FROM works INNER JOIN work_analyses ON work_analyses.work_analysis_id = works.work_analysis_id WHERE work_analyses.tenant_id = ?";
		const runWithSkillCount = async (skillCount: number) => {
			skillDefinitions.clear();
			skillWorks.clear();
			skillQueries.length = 0;
			skillDefinitions.set(
				"tenant-aurora",
				Array.from({ length: skillCount }, (_, index) => ({
					...skill("Invoice"),
					skillId: `skill-aurora-${index}` as never,
				})),
			);
			const baseDatabase = createDatabase("Invoice");
			let workReadCount = 0;
			const database = new Proxy(baseDatabase, {
				get(target, property, receiver) {
					if (property !== "prepare")
						return Reflect.get(target, property, receiver);
					return (query: string) => {
						const statement = target.prepare(query);
						if (query !== workReadQuery) return statement;
						return new Proxy(statement, {
							get(statementTarget, statementProperty, statementReceiver) {
								if (statementProperty !== "all")
									return Reflect.get(
										statementTarget,
										statementProperty,
										statementReceiver,
									);
								return () => {
									workReadCount += 1;
									return statementTarget.all();
								};
							},
						});
					};
				},
			}) as typeof baseDatabase;
			await runDailyWorkAnalysis(
				createEnvironment(database, "skill-map") as never,
				scheduledTime,
			);
			return {
				workReadCount,
				linkedSkillIds: [...skillWorks.values()].map(
					(works) => works[0]?.skillId,
				),
			};
		};

		const twoSkills = await runWithSkillCount(2);
		const twentySkills = await runWithSkillCount(20);
		expect(twentySkills.workReadCount).toBe(twoSkills.workReadCount);
		expect(twoSkills.linkedSkillIds).toHaveLength(2);
		expect(twentySkills.linkedSkillIds).toHaveLength(20);
		expect(twentySkills.linkedSkillIds).toEqual(
			Array.from({ length: 20 }, (_, index) => `skill-aurora-${index}`),
		);
	});

	it("does not query or link skills when the skill-map flag is disabled", async () => {
		skillDefinitions.set("tenant-aurora", [skill("Invoice")]);

		await runDailyWorkAnalysis(
			createEnvironment(createDatabase("Invoice")) as never,
			scheduledTime,
		);

		expect(skillQueries).toEqual([]);
		expect(skillWorks.size).toBe(0);
	});

	it.each([
		{
			name: "already has a linked work",
			linkStatus: "linked" as const,
			expected: ["analysis-aurora:work:1"],
			saves: true,
		},
		{
			name: "previously excluded the normalized name",
			linkStatus: "excluded" as const,
			expected: ["older-work"],
			saves: false,
		},
	])(
		"applies the later normalized-name rule: $name",
		async ({ linkStatus, expected, saves }) => {
			skillDefinitions.set("tenant-aurora", [skill("Invoice")]);
			skillWorks.set("tenant-aurora:skill-aurora", [
				{
					skillId: "skill-aurora" as never,
					workId: "older-work",
					linkStatus,
				},
			]);

			await runDailyWorkAnalysis(
				createEnvironment(createDatabase("Invoice"), "skill-map") as never,
				scheduledTime,
			);

			expect(
				skillWorks
					.get("tenant-aurora:skill-aurora")
					?.map((work) => work.workId),
			).toEqual(expected);
			expect(skillQueries.includes("saveSkillWorks:tenant-aurora")).toBe(saves);
		},
	);

	it("logs tenant failure, aggregates it, and still links the next tenant", async () => {
		skillDefinitions.set("tenant-aurora", [skill("Invoice")]);
		skillDefinitions.set("tenant-borealis", [
			{
				...skill("Invoice"),
				skillId: "skill-borealis" as never,
				tenantId: "tenant-borealis" as never,
			},
		]);
		skillFailures.add("tenant-aurora");
		const database = fakeD1Database({
			"SELECT tenant_id, tenant_name FROM tenants ORDER BY tenant_name": [
				{ tenant_id: "tenant-aurora", tenant_name: "Aurora" },
				{ tenant_id: "tenant-borealis", tenant_name: "Borealis" },
			],
			"SELECT * FROM users WHERE tenant_id = ?": (values) => [
				{
					user_id:
						values[0] === "tenant-aurora" ? "user-aurora" : "user-borealis",
					tenant_id: values[0],
					display_name: "Fictional User",
					login_email: "user@example.test",
					account_status: "active",
				},
			],
			"SELECT recording_id, recorder_user_id, started_at, stopped_at, recording_status, interrupted FROM recordings WHERE recorder_user_id IN (?)":
				recordings,
			"SELECT work_id, work_name FROM works WHERE work_analysis_id = ?": (
				values,
			) => [{ work_id: `${values[0]}:work:1`, work_name: "Invoice" }],
		});
		const errorSpy = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);

		await expect(
			runDailyWorkAnalysis(
				createEnvironment(database, "skill-map") as never,
				scheduledTime,
			),
		).rejects.toBeInstanceOf(AggregateError);

		expect(errorSpy).toHaveBeenCalledWith(expect.any(Error));
		expect(skillWorks.get("tenant-borealis:skill-borealis")).toEqual([
			{
				skillId: "skill-borealis" as never,
				workId: "analysis-aurora:work:1",
				linkStatus: "linked",
			},
		]);
	});
});
