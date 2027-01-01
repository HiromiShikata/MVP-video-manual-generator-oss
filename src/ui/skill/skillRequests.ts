export type SkillFetch = (
	input: string,
	init?: RequestInit,
) => Promise<Response>;

export class SkillRequestError extends Error {
	constructor(readonly status: number) {
		super(`Skill request failed with status ${status}`);
	}
}

const requireOk = (response: Response): void => {
	if (!response.ok) throw new SkillRequestError(response.status);
};

const jsonPost = (body: unknown): RequestInit => ({
	method: "POST",
	headers: { "content-type": "application/json" },
	body: JSON.stringify(body),
});

export type ManualReadingStatusValue = {
	currentVersionNumber: number;
	viewerReadAt: string | null;
};

export type ManualQuestionValue = {
	manualQuestionId: string;
	manualId: string;
	manualName: string;
	manualVersionNumber: number;
	stepNumber: number;
	stepTitle: string;
	questionText: string;
	askedByUserId: string;
	askedByUserName: string;
	askedAt: string;
	answer: {
		answerText: string;
		answeredByUserName: string;
		answeredAt: string;
	} | null;
	canAnswer: boolean;
};

export type SkillSummaryValue = {
	skillId: string;
	skillName: string;
};

export const fetchManualReadingStatus = async (
	fetchFunction: SkillFetch,
	manualId: string,
): Promise<ManualReadingStatusValue> => {
	const response = await fetchFunction(
		`/api/manuals/${encodeURIComponent(manualId)}/reading-status`,
	);
	requireOk(response);
	return (await response.json()) as ManualReadingStatusValue;
};

export const recordManualReading = async (
	fetchFunction: SkillFetch,
	input: { manualId: string; manualVersionNumber: number },
): Promise<{ readAt: string }> => {
	const response = await fetchFunction(
		`/api/manuals/${encodeURIComponent(input.manualId)}/versions/${input.manualVersionNumber}/readings`,
		jsonPost({}),
	);
	requireOk(response);
	return (await response.json()) as { readAt: string };
};

export const fetchManualQuestions = async (
	fetchFunction: SkillFetch,
	manualId: string,
): Promise<ManualQuestionValue[]> => {
	const response = await fetchFunction(
		`/api/manuals/${encodeURIComponent(manualId)}/questions`,
	);
	requireOk(response);
	return ((await response.json()) as { questions: ManualQuestionValue[] })
		.questions;
};

export const askManualQuestion = async (
	fetchFunction: SkillFetch,
	input: {
		manualId: string;
		manualVersionNumber: number;
		stepNumber: number;
		questionText: string;
	},
): Promise<void> => {
	const response = await fetchFunction(
		`/api/manuals/${encodeURIComponent(input.manualId)}/questions`,
		jsonPost({
			manualVersionNumber: input.manualVersionNumber,
			stepNumber: input.stepNumber,
			questionText: input.questionText,
		}),
	);
	requireOk(response);
};

export const answerManualQuestion = async (
	fetchFunction: SkillFetch,
	input: { manualQuestionId: string; answerText: string },
): Promise<void> => {
	const response = await fetchFunction(
		`/api/manual-questions/${encodeURIComponent(input.manualQuestionId)}/answer`,
		jsonPost({ answerText: input.answerText }),
	);
	requireOk(response);
};

export const fetchUnansweredManualQuestions = async (
	fetchFunction: SkillFetch,
): Promise<ManualQuestionValue[]> => {
	const response = await fetchFunction(
		"/api/manual-questions?status=unanswered",
	);
	requireOk(response);
	return ((await response.json()) as { questions: ManualQuestionValue[] })
		.questions;
};

export type ManualReadingStatusItemValue = ManualReadingStatusValue & {
	manualId: string;
};

export const fetchManualReadingStatuses = async (
	fetchFunction: SkillFetch,
): Promise<ManualReadingStatusItemValue[]> => {
	const response = await fetchFunction("/api/manual-reading-statuses");
	requireOk(response);
	return (
		(await response.json()) as {
			readingStatuses: ManualReadingStatusItemValue[];
		}
	).readingStatuses;
};

export const fetchSkillSummaries = async (
	fetchFunction: SkillFetch,
): Promise<SkillSummaryValue[]> => {
	const response = await fetchFunction("/api/skills");
	requireOk(response);
	return ((await response.json()) as { skills: SkillSummaryValue[] }).skills;
};

export type SkillMapOrganizationOptionValue = {
	organizationId: string;
	organizationName: string;
};

export type SkillMapPersonOptionValue = {
	userId: string;
	organizationId: string;
};

export type SkillMapSummaryValue = {
	skills: SkillSummaryValue[];
	organizations: SkillMapOrganizationOptionValue[];
	people: SkillMapPersonOptionValue[];
};

export const fetchSkillMapSummary = async (
	fetchFunction: SkillFetch,
): Promise<SkillMapSummaryValue> => {
	const response = await fetchFunction("/api/skills");
	requireOk(response);
	const body = (await response.json()) as {
		skills: SkillSummaryValue[];
		organizations?: SkillMapOrganizationOptionValue[];
		people?: SkillMapPersonOptionValue[];
	};
	return {
		skills: body.skills,
		organizations: body.organizations ?? [],
		people: body.people ?? [],
	};
};

export const fetchViewerUserId = async (
	fetchFunction: SkillFetch,
): Promise<string | null> => {
	const response = await fetchFunction("/api/me");
	requireOk(response);
	const body = (await response.json()) as { user?: { userId?: string } };
	return body.user?.userId ?? null;
};

export const createSkillWithWorks = async (
	fetchFunction: SkillFetch,
	input: { skillName: string; workIds: string[]; organizationIds: string[] },
): Promise<{ skillId: string; created: boolean }> => {
	const response = await fetchFunction("/api/skills", jsonPost(input));
	requireOk(response);
	return (await response.json()) as { skillId: string; created: boolean };
};

export const addWorksToSkill = async (
	fetchFunction: SkillFetch,
	input: { skillId: string; workIds: string[] },
): Promise<void> => {
	const response = await fetchFunction(
		`/api/skills/${encodeURIComponent(input.skillId)}/works`,
		jsonPost({ workIds: input.workIds }),
	);
	requireOk(response);
};
