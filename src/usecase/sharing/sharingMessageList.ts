import { canViewSharingConversation } from "../../domain/sharing/canViewSharingConversation";
import type { SharingMessage } from "../../domain/sharing/SharingMessage";
import type { User } from "../../domain/user/User";
import type { SharingUseCaseDependencies } from "./sharingPorts";
export const sharingMessageList = async (
	deps: SharingUseCaseDependencies,
	input: { viewer: User; workSharingSessionId: string },
): Promise<
	| { status: "ok"; messages: SharingMessage[] }
	| { status: "notFound" }
	| { status: "notRecipient" }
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
	const messages =
		await deps.sharingMessageRepository.listSharingMessagesBySessionId({
			workSharingSessionId: input.workSharingSessionId,
		});
	return {
		status: "ok",
		messages: messages.sort(
			(left, right) => Date.parse(left.spokenAt) - Date.parse(right.spokenAt),
		),
	};
};
