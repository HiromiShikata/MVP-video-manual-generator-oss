import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type {
	WorkSharingRequestRecordingClip,
	WorkSharingRequestWorkStatistics,
} from "../../domain/sharing/WorkSharingRequestDetailReader";
import { canViewSharingConversation } from "../../domain/sharing/canViewSharingConversation";
import type { User } from "../../domain/user/User";
import type { SharingUseCaseDependencies } from "./sharingPorts";
export const workSharingRequestGet = async (
	deps: SharingUseCaseDependencies,
	input: { viewer: User; workSharingRequestId: string },
): Promise<
	| {
			status: "ok";
			request: WorkSharingRequest & {
				workStatistics?: WorkSharingRequestWorkStatistics | null;
				recordingClips?: WorkSharingRequestRecordingClip[];
			};
	  }
	| { status: "notFound" }
	| { status: "notRecipient" }
> => {
	const request =
		await deps.workSharingRequestRepository.findWorkSharingRequestById({
			workSharingRequestId: input.workSharingRequestId,
		});
	if (request === null) return { status: "notFound" };
	if (!canViewSharingConversation({ viewer: input.viewer, request }))
		return { status: "notRecipient" };
	if (deps.workSharingRequestDetailReader === undefined)
		return { status: "ok", request };
	const detail =
		await deps.workSharingRequestDetailReader.readWorkSharingRequestDetail({
			workId: request.workId,
			recipientUserId: request.recipientUserId,
		});
	return { status: "ok", request: { ...request, ...detail } };
};
