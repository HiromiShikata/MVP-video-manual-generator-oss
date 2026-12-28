import type { SharingMessage } from "../../domain/sharing/SharingMessage";
import { canViewSharingConversation } from "../../domain/sharing/canViewSharingConversation";
import type { User } from "../../domain/user/User";
import type { SharingUseCaseDependencies } from "./sharingPorts";

export const sharingAiReplyCreate = async (
	deps: SharingUseCaseDependencies,
	input: { viewer: User; workSharingSessionId: string },
): Promise<
	| { status: "created"; message: SharingMessage }
	| { status: "notFound" }
	| { status: "notRecipient" }
	| { status: "sessionEnded" }
	| { status: "notChatSession" }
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
	if (session.sharingMode !== "chat") return { status: "notChatSession" };
	const conversation =
		await deps.sharingMessageRepository.listSharingMessagesBySessionId({
			workSharingSessionId: input.workSharingSessionId,
		});
	const messageText = await deps.sharingTextReplyWriter.writeReply({
		workSharingRequest: request,
		conversation,
	});
	const message: SharingMessage = {
		workSharingSessionId: input.workSharingSessionId,
		speaker: "ai",
		messageText,
		spokenAt: deps.now(),
	};
	await deps.sharingMessageRepository.saveSharingMessage(message);
	return { status: "created", message };
};
