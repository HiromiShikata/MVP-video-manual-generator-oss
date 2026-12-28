import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkAnalysisPending } from "./WorkAnalysisPending";

describe("WorkAnalysisPending", () => {
	it("shows the recorded day count against the required count with a progress bar", () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");

		render(<WorkAnalysisPending recordedDayCount={2} requiredDayCount={3} />);

		expect(screen.getByText("2 / 3日")).toBeTruthy();
		const progress = screen.getByRole("progressbar");
		expect(progress.getAttribute("aria-valuenow")).toBe("2");
		expect(progress.getAttribute("aria-valuemax")).toBe("3");
		expect(fetchSpy).not.toHaveBeenCalled();
		fetchSpy.mockRestore();
	});

	it.each([
		{ recordedDayCount: 2, requiredDayCount: 3 },
		{ recordedDayCount: 0, requiredDayCount: 3 },
	])(
		"names the recorded-day progress bar 録画した日 and exposes recorded $recordedDayCount of $requiredDayCount",
		({ recordedDayCount, requiredDayCount }) => {
			const { container } = render(
				<WorkAnalysisPending
					recordedDayCount={recordedDayCount}
					requiredDayCount={requiredDayCount}
				/>,
			);

			const progress = within(container).getByRole("progressbar", {
				name: "録画した日",
			});
			expect(progress.getAttribute("aria-valuenow")).toBe(
				String(recordedDayCount),
			);
			expect(progress.getAttribute("aria-valuemax")).toBe(
				String(requiredDayCount),
			);
		},
	);

	it("renders the decorative ListChecks icon above 録画した日 without the text glyph", () => {
		const { container } = render(
			<WorkAnalysisPending recordedDayCount={2} requiredDayCount={3} />,
		);

		expect(
			container.querySelector('svg.lucide-list-checks[aria-hidden="true"]'),
		).not.toBeNull();
		expect(screen.queryByText("☑")).toBeNull();
	});

	it("fills the recorded-day progress bar with the approved slate colour", () => {
		const { container } = render(
			<WorkAnalysisPending recordedDayCount={2} requiredDayCount={3} />,
		);

		const fill = container.querySelector('[role="progressbar"] > div');
		expect(fill?.classList.contains("bg-slate-500")).toBe(true);
	});
});
