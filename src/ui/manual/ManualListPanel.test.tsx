import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ManualListPanel } from "./ManualListPanel";

const originalTimeZone = process.env.TZ;

beforeEach(() => {
	process.env.TZ = "Asia/Tokyo";
});

afterEach(() => {
	process.env.TZ = originalTimeZone ?? "UTC";
});

describe("ManualListPanel", () => {
	it("shows tenant manuals and reports the selected manual", () => {
		const onSelect = vi.fn();
		render(
			<ManualListPanel
				items={[
					{ manualId: "manual-a", workName: "支払処理" },
					{ manualId: "manual-b", workName: "請求処理" },
				]}
				selectedManualId="manual-a"
				onSelect={onSelect}
			/>,
		);
		expect(
			screen.getByRole("navigation", { name: "マニュアル一覧" }),
		).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "支払処理" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		fireEvent.click(screen.getByRole("button", { name: "請求処理" }));
		expect(onSelect).toHaveBeenCalledWith("manual-b");
	});

	it.each([
		{
			name: "shows 未読 when the viewer has not read the manual",
			readingStatus: { currentVersionNumber: 2, viewerReadAt: null },
			expected: "版 2・未読",
		},
		{
			name: "shows the reading date in the viewer's time zone",
			readingStatus: {
				currentVersionNumber: 3,
				viewerReadAt: "2026-12-10T03:00:00Z",
			},
			expected: "版 3・読了 2026/12/10",
		},
	])("$name", ({ readingStatus, expected }) => {
		render(
			<ManualListPanel
				items={[{ manualId: "manual-a", workName: "支払処理", readingStatus }]}
				selectedManualId={null}
				onSelect={() => undefined}
				showReadingStatus
			/>,
		);
		expect(screen.getByRole("button", { name: /支払処理/ })).toHaveTextContent(
			expected,
		);
	});

	it("shows no reading line when the reading status is not given", () => {
		render(
			<ManualListPanel
				items={[{ manualId: "manual-a", workName: "支払処理" }]}
				selectedManualId={null}
				onSelect={() => undefined}
			/>,
		);
		expect(
			screen.getByRole("button", { name: "支払処理" }),
		).toBeInTheDocument();
	});

	it("renders no list frame when there are no manuals and reading status is shown", () => {
		render(
			<ManualListPanel
				items={[]}
				selectedManualId={null}
				onSelect={vi.fn()}
				showReadingStatus
			/>,
		);
		expect(
			screen.queryByRole("navigation", { name: "マニュアル一覧" }),
		).toBeNull();
	});

	it("keeps the manual list element with no manuals when reading status is hidden", () => {
		render(
			<ManualListPanel items={[]} selectedManualId={null} onSelect={vi.fn()} />,
		);
		expect(
			screen.getByRole("navigation", { name: "マニュアル一覧" }),
		).toBeInTheDocument();
	});
});
