import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { WorkListGetResult } from "../../usecase/workList/WorkListGetUseCase";
import { WorkListPageContainer } from "./WorkListPageContainer";

const pendingResult: Extract<WorkListGetResult, { status: "pending" }> = {
	status: "pending",
	recordedDayCount: 2,
	requiredDayCount: 3,
};

vi.mock("./useWorks", () => ({
	useWorks: () => ({ loading: false, error: null, data: pendingResult }),
}));

describe("WorkListPageContainer", () => {
	it("passes hook state to the presentational page", () => {
		render(<WorkListPageContainer />);

		expect(screen.getByRole("heading", { name: "業務" })).toBeInTheDocument();
		expect(screen.getByText("2 / 3日")).toBeInTheDocument();
	});
});
