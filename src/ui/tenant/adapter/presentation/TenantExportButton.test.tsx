import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TenantExportButton } from "./TenantExportButton";

describe("TenantExportButton", () => {
	it("renders Japanese export copy and calls onExport", () => {
		const onExport = vi.fn();
		render(<TenantExportButton showExport onExport={onExport} />);
		const button = screen.getByRole("button", {
			name: "テナントデータをエクスポート",
		});
		fireEvent.click(button);
		expect(onExport).toHaveBeenCalledTimes(1);
	});
	it("is hidden when export is disabled", () => {
		render(<TenantExportButton showExport={false} onExport={vi.fn()} />);
		expect(screen.queryByRole("button")).toBeNull();
	});
});
