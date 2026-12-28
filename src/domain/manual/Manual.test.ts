import { describe, expect, it } from "vitest";
import type { Manual } from "./Manual";

describe("manual", () => {
	it("represents a manual", () => {
		const manual: Manual = {
			manualId: "manual-1",
			workId: "work-1",
			voiceReuseAllowed: true,
		};

		expect(manual).toEqual({
			manualId: "manual-1",
			workId: "work-1",
			voiceReuseAllowed: true,
		});
	});
});
