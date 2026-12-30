import { describe, expect, it } from "vitest";
import {
	addWorksToSkill,
	answerManualQuestion,
	askManualQuestion,
	createSkillWithWorks,
	fetchManualReadingStatus,
	fetchUnansweredManualQuestions,
	fetchUnansweredSkillSharingRequests,
	type SkillFetch,
	SkillRequestError,
} from "./skillRequests";

type Call = { url: string; method: string; body: unknown };

const recordingFetch = (response: Response) => {
	const calls: Call[] = [];
	const fetchFunction: SkillFetch = async (input, init) => {
		calls.push({
			url: input,
			method: init?.method ?? "GET",
			body:
				init?.body === undefined ? undefined : JSON.parse(String(init.body)),
		});
		return response;
	};
	return { calls, fetchFunction };
};

describe("skill requests", () => {
	it.each([
		{
			name: "reads the manual reading status",
			run: (fetchFunction: SkillFetch) =>
				fetchManualReadingStatus(fetchFunction, "manual-1"),
			response: Response.json({ currentVersionNumber: 3, viewerReadAt: null }),
			url: "/api/manuals/manual-1/reading-status",
			method: "GET",
			body: undefined,
		},
		{
			name: "asks a question on a step of a version",
			run: (fetchFunction: SkillFetch) =>
				askManualQuestion(fetchFunction, {
					manualId: "manual-1",
					manualVersionNumber: 3,
					stepNumber: 2,
					questionText: "取引先の選び方",
				}),
			response: Response.json({ manualQuestionId: "q-1" }, { status: 201 }),
			url: "/api/manuals/manual-1/questions",
			method: "POST",
			body: {
				manualVersionNumber: 3,
				stepNumber: 2,
				questionText: "取引先の選び方",
			},
		},
		{
			name: "answers a question",
			run: (fetchFunction: SkillFetch) =>
				answerManualQuestion(fetchFunction, {
					manualQuestionId: "q-1",
					answerText: "宛名で選ぶ",
				}),
			response: Response.json({}),
			url: "/api/manual-questions/q-1/answer",
			method: "POST",
			body: { answerText: "宛名で選ぶ" },
		},
		{
			name: "lists the unanswered questions",
			run: (fetchFunction: SkillFetch) =>
				fetchUnansweredManualQuestions(fetchFunction),
			response: Response.json({ questions: [] }),
			url: "/api/manual-questions?status=unanswered",
			method: "GET",
			body: undefined,
		},
		{
			name: "lists the unanswered skill sharing requests",
			run: (fetchFunction: SkillFetch) =>
				fetchUnansweredSkillSharingRequests(fetchFunction),
			response: Response.json({ sharingRequests: [] }),
			url: "/api/skill-sharing-requests?status=unanswered",
			method: "GET",
			body: undefined,
		},
		{
			name: "creates a skill with works",
			run: (fetchFunction: SkillFetch) =>
				createSkillWithWorks(fetchFunction, {
					skillName: "請求書の登録",
					workIds: ["work-1"],
				}),
			response: Response.json(
				{ skillId: "skill-1", created: true },
				{ status: 201 },
			),
			url: "/api/skills",
			method: "POST",
			body: { skillName: "請求書の登録", workIds: ["work-1"] },
		},
		{
			name: "adds works to an existing skill",
			run: (fetchFunction: SkillFetch) =>
				addWorksToSkill(fetchFunction, {
					skillId: "skill-1",
					workIds: ["work-2"],
				}),
			response: Response.json({}),
			url: "/api/skills/skill-1/works",
			method: "POST",
			body: { workIds: ["work-2"] },
		},
	])("$name", async ({ run, response, url, method, body }) => {
		const { calls, fetchFunction } = recordingFetch(response);
		await run(fetchFunction);
		expect(calls).toEqual([{ url, method, body }]);
	});

	it.each([
		{ status: 400, name: "a validation error" },
		{ status: 403, name: "a permission error" },
		{ status: 404, name: "a missing skill" },
		{ status: 409, name: "a duplicate request" },
	])(
		"maps $name to SkillRequestError with status $status",
		async ({ status }) => {
			const { fetchFunction } = recordingFetch(new Response("{}", { status }));
			const error = await askManualQuestion(fetchFunction, {
				manualId: "manual-1",
				manualVersionNumber: 1,
				stepNumber: 1,
				questionText: "質問",
			}).catch((caught: unknown) => caught);
			expect(error).toBeInstanceOf(SkillRequestError);
			expect((error as SkillRequestError).status).toBe(status);
		},
	);
});
