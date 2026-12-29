import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import { createWorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type { User } from "../../domain/user/User";
import {
	type SharingUseCaseDependencies,
	WorkSharingRequestAlreadyHasSessionError,
} from "./sharingPorts";
export const workSharingSessionCreate = async (
	deps: SharingUseCaseDependencies,
	input: {
		viewer: User;
		workSharingRequestId: string;
		sharingMode: "voice" | "chat";
		sharingMethod: "newScreenShare" | "replayRecording";
	},
): Promise<
	| { status: "started"; session: WorkSharingSession }
	| { status: "existing"; session: WorkSharingSession }
	| { status: "notFound" }
	| { status: "notRecipient" }
	| { status: "alreadyStarted" }
	| { status: "limitReached" }
> => {
	const request =
		await deps.workSharingRequestRepository.findWorkSharingRequestById({
			workSharingRequestId: input.workSharingRequestId,
		});
	if (request === null) return { status: "notFound" };
	if (
		request.recipientUserId !== input.viewer.userId ||
		input.viewer.accountStatus !== "active"
	)
		return { status: "notRecipient" };
	const existingSession =
		await deps.workSharingSessionRepository.findWorkSharingSessionByWorkSharingRequestId(
			{ workSharingRequestId: input.workSharingRequestId },
		);
	if (existingSession !== null)
		return { status: "existing", session: existingSession };
	const created = createWorkSharingSession({
		workSharingSessionId: crypto.randomUUID(),
		workSharingRequestId: input.workSharingRequestId,
		sharingMode: input.sharingMode,
		sharingMethod: input.sharingMethod,
		startedAt: deps.now(),
	});
	if (created.status !== "ok") throw new Error(created.reason);
	try {
		await deps.workSharingSessionRepository.saveWorkSharingSession(
			created.session,
		);
	} catch (error) {
		if (error instanceof WorkSharingRequestAlreadyHasSessionError)
			return { status: "alreadyStarted" };
		throw error;
	}
	const usage = await deps.consumeDailyOperation({
		userId: input.viewer.userId,
		operation: "startSharingSession",
		occurredAt: deps.now(),
	});
	if (usage.status === "limitReached") {
		await deps.workSharingSessionRepository.deleteWorkSharingSession({
			workSharingSessionId: created.session.workSharingSessionId,
		});
		return { status: "limitReached" };
	}
	const result: { status: "started"; session: WorkSharingSession } = {
		status: "started",
		session: created.session,
	};
	Object.defineProperty(result, "session", {
		value: created.session,
		enumerable: false,
	});
	return result;
};
