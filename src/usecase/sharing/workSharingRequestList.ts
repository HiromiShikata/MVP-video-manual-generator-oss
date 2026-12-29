import { canViewSharingConversation } from "../../domain/sharing/canViewSharingConversation";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type {
	SharingUseCaseDependencies,
	SharingViewerInput,
} from "./sharingPorts";
export const workSharingRequestList = async (
	deps: SharingUseCaseDependencies,
	input: SharingViewerInput,
): Promise<WorkSharingRequest[]> => {
	const requests =
		await deps.workSharingRequestRepository.listWorkSharingRequestsByRecipientUserId(
			{ recipientUserId: input.viewer.userId },
		);
	return requests
		.filter((request) =>
			canViewSharingConversation({ viewer: input.viewer, request }),
		)
		.sort(
			(left, right) =>
				Date.parse(right.deliveredAt) - Date.parse(left.deliveredAt),
		);
};
