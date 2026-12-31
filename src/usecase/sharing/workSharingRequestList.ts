import { canViewSharingConversation } from "../../domain/sharing/canViewSharingConversation";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type {
	SharingUseCaseDependencies,
	SharingViewerInput,
} from "./sharingPorts";

export type WorkSharingRequestListItem = WorkSharingRequest & {
	workName: string;
};

export const workSharingRequestList = async (
	deps: SharingUseCaseDependencies,
	input: SharingViewerInput,
): Promise<WorkSharingRequestListItem[]> => {
	const requests =
		await deps.workSharingRequestRepository.listWorkSharingRequestsByRecipientUserId(
			{ recipientUserId: input.viewer.userId },
		);
	const visible = requests
		.filter((request) =>
			canViewSharingConversation({ viewer: input.viewer, request }),
		)
		.sort(
			(left, right) =>
				Date.parse(right.deliveredAt) - Date.parse(left.deliveredAt),
		);
	return Promise.all(
		visible.map(async (request) => {
			const detail =
				deps.workSharingRequestDetailReader === undefined
					? undefined
					: await deps.workSharingRequestDetailReader.readWorkSharingRequestDetail(
							{
								workId: request.workId,
								recipientUserId: request.recipientUserId,
							},
						);
			return { ...request, workName: detail?.workName ?? "" };
		}),
	);
};
