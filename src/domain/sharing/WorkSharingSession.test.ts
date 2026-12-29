import { describe, expect, it } from "vitest";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { WorkSharingSession } from "./WorkSharingSession";
import {
	createWorkSharingSession,
	endWorkSharingSession,
} from "./WorkSharingSession";

const startedAt = "2026-12-23T00:00:00Z" as UtcIso8601;
const endedAt = "2026-12-23T01:00:00Z" as UtcIso8601;
const session: WorkSharingSession = {
	workSharingSessionId: "session-1",
	workSharingRequestId: "request-1",
	sharingMode: "voice",
	sharingMethod: "newScreenShare",
	startedAt,
	endedAt: null,
};

describe("work sharing session", () => {
	it("creates an active session with no end time", () => {
		const input = {
			workSharingSessionId: "session-2",
			workSharingRequestId: "request-2",
			sharingMode: "chat" as const,
			sharingMethod: "replayRecording" as const,
			startedAt,
		};

		expect(createWorkSharingSession(input)).toEqual({
			status: "ok",
			session: { ...input, endedAt: null },
		});
	});

	it("ends an active session at the given time", () => {
		expect(endWorkSharingSession(session, endedAt)).toEqual({
			status: "ok",
			session: { ...session, endedAt },
		});
	});

	it("rejects ending before the session started", () => {
		expect(
			endWorkSharingSession(session, "2026-12-22T23:59:59Z" as UtcIso8601),
		).toEqual({ status: "error", reason: "endedBeforeStarted" });
	});

	it("rejects ending a session that already ended", () => {
		expect(endWorkSharingSession({ ...session, endedAt }, endedAt)).toEqual({
			status: "error",
			reason: "alreadyEnded",
		});
	});
});
