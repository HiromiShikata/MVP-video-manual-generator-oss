import { apiFetch } from "../../../app/apiFetch";
import { ManualUsageApiError } from "../../domain/manualUsageApiError";
import type {
	ManualUsageInput,
	ManualUsageSource,
	ManualUsageStepOption,
	ManualUsageSummaryResponse,
} from "../../domain/manualUsagePayload";

export type ManualUsageFetcher = (
	input: RequestInfo | URL,
	init?: RequestInit,
) => Promise<Response>;

export { ManualUsageApiError } from "../../domain/manualUsageApiError";

const messageOfFailedStatus = (status: number): string => {
	if (status === 403) return "このマニュアルの利用を記録する権限がありません";
	if (status === 404) return "このマニュアルが見つかりません";
	return "通信に失敗しました。時間をおいてもう一度お試しください";
};

const requireOk = async (response: Response): Promise<void> => {
	if (response.ok) return;
	throw new ManualUsageApiError(
		response.status,
		messageOfFailedStatus(response.status),
	);
};

export const fetchManualUsageSummary = async (
	manualId: string,
	fetcher: ManualUsageFetcher = apiFetch,
): Promise<ManualUsageSummaryResponse> => {
	const response = await fetcher(
		`/api/manuals/${encodeURIComponent(manualId)}/usage-summary`,
	);
	await requireOk(response);
	return (await response.json()) as ManualUsageSummaryResponse;
};

type ManualDetailSourceBody = {
	versions?: { manualVersionNumber: number }[];
	document?: {
		steps?: { stepNumber: number; instruction: string }[];
	} | null;
};

export const fetchManualUsageSource = async (
	manualId: string,
	fetcher: ManualUsageFetcher = apiFetch,
): Promise<ManualUsageSource> => {
	const response = await fetcher(
		`/api/manuals/${encodeURIComponent(manualId)}`,
	);
	await requireOk(response);
	const body = (await response.json()) as ManualDetailSourceBody;
	const versionNumbers = (body.versions ?? []).map(
		(version) => version.manualVersionNumber,
	);
	const steps: ManualUsageStepOption[] = (body.document?.steps ?? []).map(
		(step) => ({ stepNumber: step.stepNumber, instruction: step.instruction }),
	);
	return {
		latestVersionNumber:
			versionNumbers.length === 0 ? null : Math.max(...versionNumbers),
		steps,
	};
};

export const createManualUsage = async (
	manualId: string,
	manualVersionNumber: number,
	input: ManualUsageInput,
	fetcher: ManualUsageFetcher = apiFetch,
): Promise<string> => {
	const response = await fetcher(
		`/api/manuals/${encodeURIComponent(manualId)}/versions/${manualVersionNumber}/usages`,
		{
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(input),
		},
	);
	await requireOk(response);
	const body = (await response.json()) as { manualUsageId: string };
	return body.manualUsageId;
};
