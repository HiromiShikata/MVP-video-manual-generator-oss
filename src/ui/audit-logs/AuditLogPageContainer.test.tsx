import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuditLogPageContainer } from "./AuditLogPageContainer";

describe("AuditLogPageContainer", () => {
	it("renders no entries and an error when the list request is forbidden", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(
				JSON.stringify({ entries: [], operations: [], actors: [] }),
				{ status: 403 },
			),
		);

		render(<AuditLogPageContainer />);

		await waitFor(() =>
			expect(screen.getByText("監査ログを表示できません")).toBeInTheDocument(),
		);
		expect(screen.queryByText("POST /api/users")).not.toBeInTheDocument();
	});

	it.each([
		{ label: "開始", value: "2026-12-28T10:30" },
		{ label: "終了", value: "2026-12-28T11:30" },
		{ label: "利用者", value: "user-1" },
		{ label: "操作の種類", value: "POST /api/users" },
	])(
		"loads pages of 50 entries and resets the offset when $label changes",
		async ({ label, value }) => {
			const entries = Array.from({ length: 50 }, (_, index) => ({
				auditLogEntryId: `entry-${index}`,
				occurredAt: "2026-12-28T00:00:00Z",
				actorUserId: "user-1",
				actorDisplayName: "Owner",
				operation: "POST /api/users",
				targetKind: "users",
				targetId: "user-1",
				result: "succeeded",
				clientIpAddress: null,
			}));
			const fetchMock = vi
				.spyOn(globalThis, "fetch")
				.mockImplementation(async () =>
					Response.json({
						entries,
						operations: ["POST /api/users"],
						actors: [{ userId: "user-1", displayName: "Owner" }],
					}),
				);
			render(<AuditLogPageContainer />);

			await waitFor(() =>
				expect(fetchMock).toHaveBeenCalledWith(
					"/api/audit-logs?limit=50&offset=0",
				),
			);
			fireEvent.click(screen.getByRole("button", { name: "次のページ" }));
			await waitFor(() =>
				expect(fetchMock).toHaveBeenCalledWith(
					"/api/audit-logs?limit=50&offset=50",
				),
			);

			fireEvent.change(screen.getByLabelText(label), { target: { value } });
			await waitFor(() => {
				const latestUrl = new URL(
					String(fetchMock.mock.calls.at(-1)?.[0]),
					"https://example.test",
				);
				expect(latestUrl.pathname).toBe("/api/audit-logs");
				expect(latestUrl.searchParams.get("limit")).toBe("50");
				expect(latestUrl.searchParams.get("offset")).toBe("0");
			});
			fetchMock.mockRestore();
		},
	);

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
				"/api/audit-logs?from=2026-12-28T10%3A30%3A00.000Z&to=2026-12-28T11%3A30%3A00.000Z&userId=user-1&operation=POST+%2Fapi%2Fusers&limit=50&offset=0",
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
