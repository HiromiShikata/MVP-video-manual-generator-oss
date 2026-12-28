import { describe, expect, it } from "vitest";
import {
	editedManualVideoObjectKey,
	manualVideoSourceForViewer,
} from "./manualVideoSource";

describe("editedManualVideoObjectKey", () => {
	it("returns the edited video object key for a manual version", () => {
		expect(editedManualVideoObjectKey("manual-7", 12)).toBe(
			"manuals/manual-7/versions/12/edited.webm",
		);
	});
});

describe("manualVideoSourceForViewer", () => {
	it.each([
		{
			artifactKinds: [],
			result: null,
		},
		{
			artifactKinds: ["document"] as ("video" | "document")[],
			result: null,
		},
		{
			artifactKinds: ["video", "document"] as ("video" | "document")[],
			result: { objectKey: "manuals/manual-7/versions/12/edited.webm" },
		},
	])(
		"maps $artifactKinds to its viewer source",
		({ artifactKinds, result }) => {
			const source = manualVideoSourceForViewer({
				manualId: "manual-7",
				manualVersionNumber: 12,
				artifactKinds,
			});

			expect(source).toEqual(result);
			if (source !== null) {
				expect(source.objectKey.startsWith("recordings/")).toBe(false);
				expect(Object.keys(source)).toEqual(["objectKey"]);
			}
		},
	);
});
