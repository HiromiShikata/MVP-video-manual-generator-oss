import { canViewSharingConversation } from "../../domain/sharing/canViewSharingConversation";
import { answerWorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import { endWorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type { User } from "../../domain/user/User";
import type { SharingUseCaseDependencies } from "./sharingPorts";
export const workSharingSessionUpdate = async (
	deps: SharingUseCaseDependencies,
	input: { viewer: User; workSharingSessionId: string },
): Promise<
	| { status: "ended"; session: WorkSharingSession }
	| { status: "notFound" }
	| { status: "notRecipient" }
	| { status: "endedBeforeStarted" }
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
	if (session.endedAt !== null) return { status: "ended", session };
	const ended = endWorkSharingSession(session, deps.now());
	if (ended.status === "error") return { status: "endedBeforeStarted" };
	await deps.workSharingSessionRepository.saveWorkSharingSession(ended.session);
	if (deps.onWorkSharingSessionEnded !== undefined) {
		const onEnded = deps.onWorkSharingSessionEnded;
		deps.runInBackground(
			onEnded({
				workId: request.workId,
				requestedByUserId: input.viewer.userId,
			}).catch((error: unknown) => {
				const message = error instanceof Error ? error.message : String(error);
				console.error(
					`Manual generation after session ${session.workSharingSessionId} ended failed: ${message}`,
				);
			}),
		);
	}
	if (request.requestStatus === "unanswered") {
		const answered = answerWorkSharingRequest(request, "shared");
		if (answered.status === "ok")
			await deps.workSharingRequestRepository.saveWorkSharingRequest(
				answered.request,
			);
	}
	const result: { status: "ended"; session: WorkSharingSession } = {
		status: "ended",
		session: ended.session,
	};
	Object.defineProperty(result, "session", {
		value: ended.session,
		enumerable: false,
	});
	return result;
};
