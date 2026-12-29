import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuditLogPageContainer } from "./AuditLogPageContainer";

describe("AuditLogPageContainer", () => {
	it("uses the active period, user, and operation filters for CSV download", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async () =>
				Response.json({
					entries: [],
					operations: ["POST /api/users"],
					actors: [{ userId: "user-1", displayName: "Owner" }],
				}),
			);
		Object.defineProperty(URL, "createObjectURL", {
			configurable: true,
			value: vi.fn(() => "blob:test"),
		});
		Object.defineProperty(URL, "revokeObjectURL", {
			configurable: true,
			value: vi.fn(),
		});
		render(<AuditLogPageContainer />);
		await waitFor(() =>
			expect(screen.getByText("Owner").tagName).toBe("OPTION"),
		);
		fireEvent.change(screen.getByLabelText("開始"), {
			target: { value: "2026-12-28T10:30" },
		});
		fireEvent.change(screen.getByLabelText("終了"), {
			target: { value: "2026-12-28T11:30" },
		});
		fireEvent.change(screen.getByLabelText("利用者"), {
			target: { value: "user-1" },
		});
		fireEvent.change(screen.getByLabelText("操作の種類"), {
			target: { value: "POST /api/users" },
		});
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				"/api/audit-logs?from=2026-12-28T10%3A30%3A00.000Z&to=2026-12-28T11%3A30%3A00.000Z&userId=user-1&operation=POST+%2Fapi%2Fusers",
			),
		);
		fireEvent.click(screen.getByText("CSVをダウンロード"));
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				"/api/audit-logs/csv?from=2026-12-28T10%3A30%3A00.000Z&to=2026-12-28T11%3A30%3A00.000Z&userId=user-1&operation=POST+%2Fapi%2Fusers",
			),
		);
		fetchMock.mockRestore();
	});
});
