import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useManualDetail, useManualSummaries } from "./useManualRepository";

const requests = vi.hoisted(() => ({
	summaries: vi.fn(),
	detail: vi.fn(),
}));
vi.mock("./manualRepositoryRequests", () => ({
	fetchManualSummaries: requests.summaries,
	fetchManualDetail: requests.detail,
}));

describe("manual repository hooks", () => {
	it("loads summaries and selected detail", async () => {
		requests.summaries.mockResolvedValue([
			{ manualId: "manual-1", workId: "work-1", workName: "Monthly report" },
		]);
		requests.detail.mockResolvedValue({
			manualId: "manual-1",
			workId: "work-1",
			sourceRecordingIds: [],
			videoEditInstructions: [],
			versions: [],
			document: null,
		});
		const summaries = renderHook(() => useManualSummaries());
		await waitFor(() =>
			expect(summaries.result.current.summaries).toHaveLength(1),
		);
		const detail = renderHook(() => useManualDetail("manual-1"));
		await waitFor(() =>
			expect(detail.result.current.detail?.manualId).toBe("manual-1"),
		);
		const calls = requests.detail.mock.calls.length;
		detail.result.current.reload();
		await waitFor(() =>
			expect(requests.detail).toHaveBeenCalledTimes(calls + 1),
		);
	});

	it("clears detail when no manual is selected", async () => {
		const detail = renderHook(
			({ manualId }: { manualId: string | null }) => useManualDetail(manualId),
			{ initialProps: { manualId: "manual-1" as string | null } },
		);
		await waitFor(() => expect(detail.result.current.detail).not.toBeNull());
		detail.rerender({ manualId: null });
		await waitFor(() => expect(detail.result.current.detail).toBeNull());
	});
});
