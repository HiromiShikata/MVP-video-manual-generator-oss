import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WorkListSummary } from "./WorkListSummary";

describe("WorkListSummary", () => {
	it("renders the three work analysis summary cards with JST time", () => {
		render(
			<WorkListSummary
				analyzedAt="2026-01-15T00:30:00.000Z"
				analyzedRecordingDayCount={3}
				recorderCount={2}
			/>,
		);

		expect(screen.getByText("最終分析")).toBeInTheDocument();
		expect(screen.getByText("2026-01-15 09:30")).toBeInTheDocument();
		expect(screen.getByText("分析した録画")).toBeInTheDocument();
		expect(screen.getByText("3日分")).toBeInTheDocument();
		expect(screen.getByText("録画した人")).toBeInTheDocument();
		expect(screen.getByText("2人")).toBeInTheDocument();
	});
});

describe("WorkListSummary layout", () => {
	it("places the three summary cards left-aligned in one row", () => {
		render(
			<WorkListSummary
				analyzedAt="2026-12-30T00:00:00Z"
				analyzedRecordingDayCount={2}
				recorderCount={3}
			/>,
		);
		const card = screen.getByText("最終分析").closest("div.rounded-lg");
		expect(card?.parentElement).toHaveClass("flex", "justify-start");
	});
});
