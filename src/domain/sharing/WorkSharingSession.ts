export interface WorkSharingSession {
	workSharingSessionId: string;
	workSharingRequestId: string;
	sharingMode: "voice" | "chat";
	sharingMethod: "newScreenShare" | "replayRecording";
	startedAt: string;
	endedAt: string | null;
}

export type WorkSharingSessionCreationInput = Omit<
	WorkSharingSession,
	"endedAt"
>;
export type WorkSharingSessionCreationResult =
	| { status: "ok"; session: WorkSharingSession }
	| { status: "error"; reason: "invalidSharingMode" | "invalidSharingMethod" };

export const createWorkSharingSession = (
	input: WorkSharingSessionCreationInput,
): WorkSharingSessionCreationResult => ({
	status: "ok",
	session: { ...input, endedAt: null },
});

export type WorkSharingSessionEndResult =
	| { status: "ok"; session: WorkSharingSession }
	| { status: "error"; reason: "endedBeforeStarted" | "alreadyEnded" };

export const endWorkSharingSession = (
	session: WorkSharingSession,
	endedAt: string,
): WorkSharingSessionEndResult => {
	if (session.endedAt !== null)
		return { status: "error", reason: "alreadyEnded" };
	if (Date.parse(endedAt) < Date.parse(session.startedAt))
		return { status: "error", reason: "endedBeforeStarted" };
	return { status: "ok", session: { ...session, endedAt } };
};
