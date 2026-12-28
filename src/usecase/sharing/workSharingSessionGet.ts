import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type { User } from "../../domain/user/User";
import type { SharingUseCaseDependencies } from "./sharingPorts";

export const workSharingSessionGet = async (
	deps: SharingUseCaseDependencies,
	input: { viewer: User; workSharingRequestId: string },
): Promise<
	| { status: "ok"; session: WorkSharingSession }
	| { status: "notFound" }
	| { status: "notRecipient" }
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
	const session =
		await deps.workSharingSessionRepository.findWorkSharingSessionByWorkSharingRequestId(
			{ workSharingRequestId: input.workSharingRequestId },
		);
	if (session === null) return { status: "notFound" };
	return { status: "ok", session };
};
