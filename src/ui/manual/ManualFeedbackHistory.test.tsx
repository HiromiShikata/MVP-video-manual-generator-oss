import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ManualFeedbackHistory } from "./ManualFeedbackHistory";

afterEach(cleanup);

describe("ManualFeedbackHistory", () => {
	it("shows each submitted feedback with the version it was given on", () => {
		render(
			<ManualFeedbackHistory
				feedbacks={[
					{
						manualVersionNumber: 1,
						submittedAt: "2026-12-21T10:00:00Z",
						feedbackText: "振込名義の列を黒塗りにしてください",
					},
					{
						manualVersionNumber: 2,
						submittedAt: "2026-12-22T09:30:00Z",
						feedbackText: "手順 3 の順番を入れ替えてください",
					},
				]}
			/>,
		);
		expect(screen.getByText("振込名義の列を黒塗りにしてください")).toBeTruthy();
		expect(screen.getByText("手順 3 の順番を入れ替えてください")).toBeTruthy();
		expect(screen.getByText("版 1")).toBeTruthy();
		expect(screen.getByText("版 2")).toBeTruthy();
	});

	it("shows nothing when no feedback was submitted", () => {
		const { container } = render(<ManualFeedbackHistory feedbacks={[]} />);
		expect(container.textContent).toBe("");
	});
});
