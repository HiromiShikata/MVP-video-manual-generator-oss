import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PositionRow } from "./PositionsPage";
import { PositionsPage } from "./PositionsPage";

describe("positions page", () => {
	it("renders positions and submits a named rank", () => {
		const onCreatePosition = vi.fn();
		render(
			<PositionsPage
				positions={[
					{ positionId: "position-1", positionName: "部長", positionRank: 3 },
				]}
				onCreatePosition={onCreatePosition}
			/>,
		);
		expect(screen.getByRole("heading", { name: "役職" })).toBeInTheDocument();
		expect(
			screen.getByRole("columnheader", { name: "役職名" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("columnheader", { name: "順位" }),
		).toBeInTheDocument();
		expect(screen.getByText("部長")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "役職を追加" }));
		expect(screen.getByLabelText("順位")).toHaveAttribute("type", "number");
		fireEvent.change(screen.getByLabelText("役職名"), {
			target: { value: "課長" },
		});
		fireEvent.change(screen.getByLabelText("順位"), { target: { value: "2" } });
		const form = screen.getByLabelText("役職名").closest("form");
		expect(form).not.toBeNull();
		fireEvent.submit(form as HTMLFormElement);
		expect(onCreatePosition).toHaveBeenCalledWith({
			positionName: "課長",
			positionRank: 2,
		});
	});
});
