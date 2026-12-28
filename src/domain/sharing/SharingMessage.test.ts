import { describe, expect, it } from "vitest";
import type { SharingMessage } from "./SharingMessage";

describe("sharing message", () => {
	it("represents an AI message", () => {
		const message: SharingMessage = {
			workSharingSessionId: "session-1",
			speaker: "ai",
			messageText: "The work is ready.",
			spokenAt: "2026-12-23T00:00:00Z",
		};

		expect(message).toEqual({
			workSharingSessionId: "session-1",
			speaker: "ai",
			messageText: "The work is ready.",
			spokenAt: "2026-12-23T00:00:00Z",
		});
	});
});
