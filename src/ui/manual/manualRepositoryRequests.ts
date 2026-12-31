import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type {
	VideoEditAction,
	VideoEditInstruction,
} from "../../domain/manual/VideoEditInstruction";

export type ManualFetch = (
	input: string,
	init?: RequestInit,
) => Promise<Response>;

export type ManualSummaryValue = {
	manualId: string;
	workId: string;
	workName: string;
};

export type ManualVersionValue = {
	manualVersionNumber: number;
	createdAt: string;
	artifactKinds: ("video" | "document")[];
	feedbacks: { feedbackText: string; submittedAt: string }[];
};

export type ManualDetailValue = {
	manualId: string;
	workId: string;
	sourceRecordingIds: string[];
	videoEditInstructions: VideoEditInstruction[];
	versions: ManualVersionValue[];
	document: ManualDocument | null;
	voiceReuseAllowed: boolean;
	canChangeVoiceReuse: boolean;
	regenerationFailedAt?: string | null;
};

export const putManualVoiceReuseAllowed = async (
	fetchFunction: ManualFetch,
	input: { manualId: string; voiceReuseAllowed: boolean },
): Promise<{ voiceReuseAllowed: boolean }> => {
	const response = await fetchFunction(
		`/api/manuals/${encodeURIComponent(input.manualId)}/voice-reuse`,
		{
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ voiceReuseAllowed: input.voiceReuseAllowed }),
		},
	);
	await requireOk(response);
	return (await response.json()) as { voiceReuseAllowed: boolean };
};

export class ManualRequestError extends Error {
	constructor(
		readonly status: number,
		readonly reason: string | null,
	) {
		super(`Manual request failed with status ${status}`);
	}
}

const requireOk = async (response: Response): Promise<void> => {
	if (response.ok) return;
	const body = (await response.json().catch(() => null)) as {
		error?: unknown;
	} | null;
	throw new ManualRequestError(
		response.status,
		typeof body?.error === "string" ? body.error : null,
	);
};

export const fetchManualSummaries = async (
	fetchFunction: ManualFetch,
): Promise<ManualSummaryValue[]> => {
	const response = await fetchFunction("/api/manuals");
	await requireOk(response);
	return (await response.json()) as ManualSummaryValue[];
};

export type ManualCreationFailureValue = {
	workId: string;
	workName: string;
	reason: string;
};

export const fetchManualCreationFailures = async (
	fetchFunction: ManualFetch,
): Promise<ManualCreationFailureValue[]> => {
	const response = await fetchFunction("/api/manual-creation-failures");
	await requireOk(response);
	return (await response.json()) as ManualCreationFailureValue[];
};

export const postManualGenerate = async (
	fetchFunction: ManualFetch,
	workId: string,
): Promise<void> => {
	const response = await fetchFunction(
		`/api/works/${encodeURIComponent(workId)}/manual`,
		{ method: "POST" },
	);
	await requireOk(response);
};

export const fetchManualDetail = async (
	fetchFunction: ManualFetch,
	manualId: string,
): Promise<ManualDetailValue> => {
	const response = await fetchFunction(
		`/api/manuals/${encodeURIComponent(manualId)}`,
	);
	await requireOk(response);
	return (await response.json()) as ManualDetailValue;
};

export const postManualFeedback = async (
	fetchFunction: ManualFetch,
	input: {
		manualId: string;
		manualVersionNumber: number;
		feedbackText: string;
	},
): Promise<void> => {
	const response = await fetchFunction(
		`/api/manuals/${encodeURIComponent(input.manualId)}/versions/${input.manualVersionNumber}/feedbacks`,
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ feedbackText: input.feedbackText }),
		},
	);
	await requireOk(response);
};

export const postVideoEditInstruction = async (
	fetchFunction: ManualFetch,
	input: {
		manualId: string;
		manualVersionNumber: number;
		editAction: VideoEditAction;
		startOffsetSeconds: number;
		endOffsetSeconds: number;
	},
): Promise<void> => {
	const response = await fetchFunction(
		`/api/manuals/${encodeURIComponent(input.manualId)}/versions/${input.manualVersionNumber}/video-edits`,
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				editAction: input.editAction,
				startOffsetSeconds: input.startOffsetSeconds,
				endOffsetSeconds: input.endOffsetSeconds,
			}),
		},
	);
	await requireOk(response);
};

export const postEditedVideo = async (
	fetchFunction: ManualFetch,
	input: {
		manualId: string;
		sourceManualVersionNumber: number;
		webm: Blob;
		voiceIncluded: boolean;
	},
): Promise<{ manualVersionNumber: number }> => {
	const response = await fetchFunction(
		`/api/manuals/${encodeURIComponent(input.manualId)}/versions/${input.sourceManualVersionNumber}/edited-video?voiceIncluded=${input.voiceIncluded}`,
		{
			method: "POST",
			headers: { "content-type": "video/webm" },
			body: input.webm,
		},
	);
	await requireOk(response);
	return (await response.json()) as { manualVersionNumber: number };
};
