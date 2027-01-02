import { apiFetch } from "../../../app/apiFetch";
import type { WorkSharingRequestInboxStatus } from "../../domain/WorkSharingRequestInbox";

export const countUnhandledWorkSharingRequests = (
	requests: ReadonlyArray<{ requestStatus: WorkSharingRequestInboxStatus }>,
): number =>
	requests.filter((request) => request.requestStatus === "unanswered").length;

export const loadUnhandledWorkSharingRequestCount = async (): Promise<
	number | null
> => {
	try {
		const response = await apiFetch("/api/work-sharing-requests");
		if (!response.ok)
			throw new Error(`work-sharing-requests responded ${response.status}`);
		const requests = (await response.json()) as Array<{
			requestStatus: WorkSharingRequestInboxStatus;
		}>;
		return countUnhandledWorkSharingRequests(requests);
	} catch (error) {
		console.error("Failed to load the unhandled request count", error);
		return null;
	}
};
