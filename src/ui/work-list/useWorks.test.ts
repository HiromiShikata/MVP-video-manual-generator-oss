import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { WorkListGetResult } from "../../usecase/workList/WorkListGetUseCase";
import { useWorks } from "./useWorks";

const analyzedResult: Extract<WorkListGetResult, { status: "analyzed" }> = {
	status: "analyzed",
	analyzedAt: "2026-01-15T00:30:00.000Z",
	analyzedRecordingDayCount: 3,
	recorderCount: 2,
	rows: [],
};

describe("useWorks", () => {
	it("loads the work list from GET /api/works", async () => {
		const fetcher = vi
			.fn()
			.mockResolvedValue(
				new Response(JSON.stringify(analyzedResult), { status: 200 }),
			);
		const { result } = renderHook(() => useWorks(fetcher));

		expect(result.current.loading).toBe(true);
		await act(async () => {
			await Promise.resolve();
		});

		expect(fetcher).toHaveBeenCalledWith("/api/works");
		expect(result.current).toEqual({
			loading: false,
			error: null,
			data: analyzedResult,
		});
	});

	it("returns an error state when GET /api/works fails", async () => {
		const fetcher = vi.fn().mockRejectedValue(new Error("network down"));
		const { result } = renderHook(() => useWorks(fetcher));

		await act(async () => {
			await Promise.resolve();
		});

		expect(result.current.loading).toBe(false);
		expect(result.current.data).toBeNull();
		expect(result.current.error).toEqual(new Error("network down"));
	});
});
