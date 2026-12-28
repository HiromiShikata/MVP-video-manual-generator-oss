import { canViewSharingConversation } from "../../domain/sharing/canViewSharingConversation";
import type { User } from "../../domain/user/User";
import type { SharingUseCaseDependencies } from "./sharingPorts";
export const gptLiveConnectionCreate = async (
	deps: SharingUseCaseDependencies,
	input: { viewer: User; workSharingSessionId: string; offerSdp: string },
): Promise<
	| { status: "ok"; answerSdp: string }
	| { status: "notFound" }
	| { status: "notRecipient" }
	| { status: "sessionEnded" }
	| { status: "invalidOffer" }
> => {
	const session =
		await deps.workSharingSessionRepository.findWorkSharingSessionById({
			workSharingSessionId: input.workSharingSessionId,
		});
	if (session === null) return { status: "notFound" };
	const request =
		await deps.workSharingRequestRepository.findWorkSharingRequestById({
			workSharingRequestId: session.workSharingRequestId,
		});
	if (request === null) return { status: "notFound" };
	if (!canViewSharingConversation({ viewer: input.viewer, request }))
		return { status: "notRecipient" };
	if (session.endedAt !== null) return { status: "sessionEnded" };
	if (input.offerSdp.trim() === "") return { status: "invalidOffer" };
	const connection = await deps.gptLiveGateway.createConnection({
		offerSdp: input.offerSdp,
	});
	return { status: "ok", answerSdp: connection.answerSdp };
};
