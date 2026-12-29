import { canViewSharingConversation } from "../../domain/sharing/canViewSharingConversation";
import type { SharingMessage } from "../../domain/sharing/SharingMessage";
import type { User } from "../../domain/user/User";
import type { SharingUseCaseDependencies } from "./sharingPorts";
export const sharingMessageCreate = async (
	deps: SharingUseCaseDependencies,
	input: {
		viewer: User;
		workSharingSessionId: string;
		speaker: "user" | "ai";
		messageText: string;
	},
): Promise<
	| { status: "created"; message: SharingMessage }
	| { status: "notFound" }
	| { status: "notRecipient" }
	| { status: "sessionEnded" }
	| { status: "emptyMessage" }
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
	if (input.messageText.trim() === "") return { status: "emptyMessage" };
	const message: SharingMessage = {
		workSharingSessionId: input.workSharingSessionId,
		speaker: input.speaker,
		messageText: input.messageText,
		spokenAt: deps.now(),
	};
	await deps.sharingMessageRepository.saveSharingMessage(message);
	return { status: "created", message };
};
