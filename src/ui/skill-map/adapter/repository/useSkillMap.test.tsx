import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SkillMapResponse } from "../../domain/skillMapPayload";
import { useSkillMap } from "./useSkillMap";

const response: SkillMapResponse = {
	skills: [],
	people: [],
	hiddenPersonCount: 2,
	canManageProficiency: true,
	canExportProficiency: false,
};

const jsonResponse = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});

describe("useSkillMap", () => {
	it("loads the list with the organization filter in the query", async () => {
		const fetcher = vi.fn(async () => jsonResponse(response));
		const { result } = renderHook(() => useSkillMap("org-general", fetcher));

		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(fetcher).toHaveBeenCalledWith(
			"/api/skills?organizationId=org-general",
		);
		expect(result.current.data).toEqual(response);
		expect(result.current.error).toBeNull();
	});

	it("reports the HTTP status as an error without data", async () => {
		const fetcher = vi.fn(async () => jsonResponse({}, 403));
		const { result } = renderHook(() => useSkillMap(null, fetcher));

		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(result.current.data).toBeNull();
		expect(result.current.error?.message).toBe(
			"スキルの要求が失敗しました: 403",
		);
	});

	it("fetches again when reload is called", async () => {
		const fetcher = vi.fn(async () => jsonResponse(response));
		const { result } = renderHook(() => useSkillMap(null, fetcher));

		await waitFor(() => expect(result.current.loading).toBe(false));
		result.current.reload();
		await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
	});
});
