import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManualPage } from "./index";

const detailWithVersions = (
	versionNumbers: number[],
	regenerationFailedAt: string | null = null,
	includeRegenerationFailedAt = true,
) => ({
	manualId: "manual-1",
	workId: "work-1",
	sourceRecordingIds: ["recording-1"],
	videoEditInstructions: [],
	versions: versionNumbers.map((manualVersionNumber) => ({
		manualVersionNumber,
		createdAt: "2026-12-24T00:00:00Z",
		artifactKinds: ["document"],
		feedbacks:
			manualVersionNumber === 1
				? [
						{
							feedbackText: "振込名義の列を黒塗りにしてください",
							submittedAt: "2026-12-25T01:00:00Z",
						},
					]
				: [],
	})),
	document: {
		prerequisites: [],
		completionCriteria: "Done",
		steps: [],
	},
	voiceReuseAllowed: false,
	canChangeVoiceReuse: false,
	...(includeRegenerationFailedAt ? { regenerationFailedAt } : {}),
});

describe("ManualPage feedback and regeneration", () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("shows submitted feedback per version", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			const method = init?.method ?? "GET";
			if (requestUrl.endsWith("/api/manuals") && method === "GET")
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "Monthly" },
				]);
			return Response.json(detailWithVersions([1]));
		});
		render(<ManualPage />);
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Monthly" })).toBeTruthy(),
		);
		fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
		await waitFor(() =>
			expect(
				screen.getByText("振込名義の列を黒塗りにしてください"),
			).toBeTruthy(),
		);
	}, 20000);

	it("waits until the new version appears after feedback is submitted", async () => {
		let versionNumbers = [1];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			const method = init?.method ?? "GET";
			if (requestUrl.endsWith("/api/manuals") && method === "GET")
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "Monthly" },
				]);
			if (requestUrl.endsWith("/feedbacks") && method === "POST") {
				versionNumbers = [1, 2];
				return Response.json(
					{
						manualId: "manual-1",
						manualVersionNumber: 1,
						feedbackText: "振込名義の列を黒塗りにしてください",
					},
					{ status: 201 },
				);
			}
			return Response.json(detailWithVersions(versionNumbers));
		});
		render(<ManualPage selectedManualId="manual-1" />);
		await waitFor(() =>
			expect(screen.getByLabelText("フィードバック")).toBeTruthy(),
		);
		fireEvent.change(screen.getByLabelText("フィードバック"), {
			target: { value: "振込名義の列を黒塗りにしてください" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await waitFor(() =>
			expect(screen.getByText(/作り直しています/)).toBeTruthy(),
		);
		await waitFor(
			() => expect(screen.queryByText(/作り直しています/)).toBeNull(),
			{ timeout: 12000 },
		);
	}, 20000);

	it("stops polling after 60 detail reloads when no new version appears", async () => {
		vi.useFakeTimers();
		let detailRequests = 0;
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			const method = init?.method ?? "GET";
			if (requestUrl.endsWith("/api/manuals") && method === "GET")
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "Monthly" },
				]);
			if (requestUrl.endsWith("/feedbacks") && method === "POST")
				return Response.json({}, { status: 201 });
			detailRequests += 1;
			return Response.json(detailWithVersions([1]));
		});

		render(<ManualPage selectedManualId="manual-1" />);
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		fireEvent.change(screen.getByLabelText("フィードバック"), {
			target: { value: "修正してください" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(screen.getByText(/作り直しています/)).toBeInTheDocument();

		for (let reloadNumber = 0; reloadNumber < 60; reloadNumber += 1) {
			await act(async () => {
				await vi.advanceTimersByTimeAsync(5000);
			});
		}
		const requestsAfterLimit = detailRequests;
		await act(async () => {
			await vi.advanceTimersByTimeAsync(5000);
		});
		expect(detailRequests).toBe(requestsAfterLimit);
		expect(screen.queryByText(/作り直しています/)).toBeNull();
	}, 20000);

	it("keeps the previous document readable and shows one failure sentence", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			const method = init?.method ?? "GET";
			if (requestUrl.endsWith("/api/manuals") && method === "GET")
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "Monthly" },
				]);
			return Response.json(detailWithVersions([1], "2026-12-25T02:00:00Z"));
		});

		render(<ManualPage />);
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Monthly" })).toBeTruthy(),
		);
		fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
		await waitFor(() =>
			expect(
				screen.getByText(
					"作り直しに失敗したため、少し時間をおいて、フィードバックをもう一度送信してください。",
				),
			).toBeInTheDocument(),
		);
		expect(screen.getByText("Done")).toBeInTheDocument();
	});

	it("does not treat a stale failure as the result of a new feedback regeneration", async () => {
		vi.useFakeTimers();
		let feedbackSubmitted = false;
		let detailRequestsAfterFeedback = 0;
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			const method = init?.method ?? "GET";
			if (requestUrl.endsWith("/api/manuals") && method === "GET")
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "Monthly" },
				]);
			if (requestUrl.endsWith("/feedbacks") && method === "POST") {
				feedbackSubmitted = true;
				return Response.json({}, { status: 201 });
			}
			if (feedbackSubmitted) detailRequestsAfterFeedback += 1;
			return Response.json(
				detailWithVersions(
					[1],
					feedbackSubmitted && detailRequestsAfterFeedback > 1
						? "2026-12-25T03:00:00Z"
						: "2026-12-25T02:00:00Z",
				),
			);
		});

		render(<ManualPage />);
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		fireEvent.change(screen.getByLabelText("フィードバック"), {
			target: { value: "修正してください" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(screen.getByText(/作り直しています/)).toBeInTheDocument();
		expect(screen.queryByRole("alert")).toBeNull();

		await act(async () => {
			await vi.advanceTimersByTimeAsync(5000);
		});
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(screen.getByRole("alert")).toHaveTextContent(
			"作り直しに失敗したため、少し時間をおいて、フィードバックをもう一度送信してください。",
		);
		expect(screen.queryByText(/作り直しています/)).toBeNull();
	});

	it("does not show a failure notice when the detail response omits the field", async () => {
		vi.useFakeTimers();
		let feedbackSubmitted = false;
		let detailRequestsAfterFeedback = 0;
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			const method = init?.method ?? "GET";
			if (requestUrl.endsWith("/api/manuals") && method === "GET")
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "Monthly" },
				]);
			if (requestUrl.endsWith("/feedbacks") && method === "POST") {
				feedbackSubmitted = true;
				return Response.json({}, { status: 201 });
			}
			if (feedbackSubmitted) detailRequestsAfterFeedback += 1;
			return Response.json(
				detailWithVersions(
					feedbackSubmitted && detailRequestsAfterFeedback > 1 ? [1, 2] : [1],
					null,
					false,
				),
			);
		});

		render(<ManualPage />);
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(screen.queryByRole("alert")).toBeNull();
		fireEvent.change(screen.getByLabelText("フィードバック"), {
			target: { value: "修正してください" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(screen.getByText(/作り直しています/)).toBeInTheDocument();
		await act(async () => {
			await vi.advanceTimersByTimeAsync(5000);
		});
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(screen.queryByRole("alert")).toBeNull();
		expect(screen.queryByText(/作り直しています/)).toBeNull();
	});
});
