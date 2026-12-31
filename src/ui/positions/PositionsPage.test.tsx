import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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

	it("frames the table with a shaded header row when bulk upload is enabled", () => {
		render(
			<PositionsPage
				positions={[
					{ positionId: "position-1", positionName: "部長", positionRank: 3 },
				]}
				bulkUploadEnabled
			/>,
		);

		const table = screen.getByRole("table");
		expect(table.parentElement).toHaveClass(
			"rounded-lg",
			"border",
			"border-neutral-200",
			"bg-white",
		);
		expect(table.querySelector("thead")).toHaveClass("bg-neutral-50");
	});

	it("keeps the unframed table when bulk upload is disabled", () => {
		render(
			<PositionsPage
				positions={[
					{ positionId: "position-1", positionName: "部長", positionRank: 3 },
				]}
			/>,
		);

		const table = screen.getByRole("table");
		expect(table.parentElement).not.toHaveClass("rounded-lg");
		expect(table.querySelector("thead")).not.toHaveClass("bg-neutral-50");
	});

	it("keeps the original header markup when bulk upload is off", () => {
		render(
			<PositionsPage
				positions={[
					{ positionId: "position-1", positionName: "部長", positionRank: 3 },
				]}
				onCreatePosition={vi.fn()}
			/>,
		);
		const header = screen.getByRole("heading", { name: "役職" }).parentElement;
		expect(header).toHaveClass(
			"mb-6",
			"flex",
			"items-center",
			"justify-between",
		);
		expect(header).not.toHaveClass("flex-wrap", "gap-3");
		expect(
			screen.getByRole("button", { name: "役職を追加" }).parentElement,
		).toBe(header);
	});
});
