import type { SkillLevel } from "../../../../domain/skill/SkillLevel";
import { apiFetch } from "../../../app/apiFetch";

export type SkillApiFetcher = (
	input: RequestInfo | URL,
	init?: RequestInit,
) => Promise<Response>;

export class SkillApiError extends Error {
	readonly status: number;

	constructor(status: number, message: string) {
		super(message);
		this.name = "SkillApiError";
		this.status = status;
	}
}

const readJson = async <T>(response: Response): Promise<T> => {
	if (!response.ok)
		throw new SkillApiError(
			response.status,
			`スキルの要求が失敗しました: ${response.status}`,
		);
	return (await response.json()) as T;
};

export const skillListPath = (organizationId: string | null): string =>
	organizationId === null
		? "/api/skills"
		: `/api/skills?organizationId=${encodeURIComponent(organizationId)}`;

export const skillDetailPath = (skillId: string): string =>
	`/api/skills/${encodeURIComponent(skillId)}`;

export const userSkillsPath = (userId: string): string =>
	`/api/users/${encodeURIComponent(userId)}/skills`;

export const getSkillJson = async <T>(
	path: string,
	fetcher: SkillApiFetcher = apiFetch,
): Promise<T> => readJson<T>(await fetcher(path));

export const postSkillAssessment = async (
	fetcher: SkillApiFetcher,
	skillId: string,
	input: {
		assessedUserId: string;
		assessmentKind: "selfReport" | "supervisorConfirmation";
		skillLevel: SkillLevel;
		commentText: string;
	},
): Promise<{ skillAssessmentId: string }> =>
	readJson(
		await fetcher(`${skillDetailPath(skillId)}/assessments`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(input),
		}),
	);

export const postSkillSharingRequest = async (
	fetcher: SkillApiFetcher,
	skillId: string,
	recipientUserId: string,
): Promise<{ skillSharingRequestId: string }> =>
	readJson(
		await fetcher(`${skillDetailPath(skillId)}/sharing-requests`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ recipientUserId }),
		}),
	);

export const deleteSkillWork = async (
	fetcher: SkillApiFetcher,
	skillId: string,
	workId: string,
): Promise<void> => {
	const response = await fetcher(
		`${skillDetailPath(skillId)}/works/${encodeURIComponent(workId)}`,
		{ method: "DELETE" },
	);
	if (!response.ok)
		throw new SkillApiError(
			response.status,
			`業務を外せませんでした: ${response.status}`,
		);
};

export const updateSkillOrganizations = async (
	fetcher: SkillApiFetcher,
	skillId: string,
	organizationIds: string[],
): Promise<void> => {
	const response = await fetcher(`${skillDetailPath(skillId)}/organizations`, {
		method: "PUT",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ organizationIds }),
	});
	if (!response.ok)
		throw new SkillApiError(
			response.status,
			`部署を変更できませんでした: ${response.status}`,
		);
};
