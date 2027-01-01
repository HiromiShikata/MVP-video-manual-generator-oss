import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkSharingRequestInboxPage } from "./index";

const workNames: Record<string, string> = {
	"work-1": "月次決算",
	"work-2": "請求書発行",
};
const request = (id: string, workId: string, minutes: number) => ({
	workSharingRequestId: id,
	recipientUserId: "recipient-1",
	workId,
	workName: workNames[workId] ?? "",
	deliveredAt: "2026-12-24T00:00:00Z",
	estimatedRequiredMinutes: minutes,
	requestStatus: "unanswered" as const,
});
const detail = (id: string, workId: string, minutes: number, text: string) => ({
	...request(id, workId, minutes),
	requestText: text,
	recordingClips: [],
	workStatistics: null,
});
const workList = {
	status: "analyzed",
	analyzedAt: "2026-12-24T00:00:00Z",
	analyzedRecordingDayCount: 3,
	recorderCount: 1,
	rows: [
		{
			workId: "work-1",
			workName: "月次決算",
			dailyOccurrenceCount: 1,
			dailyTimeSpentSeconds: 60,
			userStatistics: [],
			manualStatus: "none",
		},
		{
			workId: "work-2",
			workName: "請求書発行",
			dailyOccurrenceCount: 1,
			dailyTimeSpentSeconds: 60,
			userStatistics: [],
			manualStatus: "none",
		},
	],
};
const jsonResponse = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});

afterEach(() => vi.restoreAllMocks());

describe("WorkSharingRequestInboxPage", () => {
	it("shows the request heading before the first fetch resolves", () => {
		vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => undefined));
		render(<WorkSharingRequestInboxPage />);
		expect(screen.getByRole("heading", { name: "依頼" })).toBeInTheDocument();
	});

	it("lists work names and estimated minutes for each request", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url === "/api/work-sharing-requests")
				return jsonResponse([
					request("request-1", "work-1", 25),
					request("request-2", "work-2", 40),
				]);
			if (url === "/api/works") return jsonResponse(workList);
			return jsonResponse({});
		});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		expect(
			screen.getByText("「請求書発行」の手順を共有してください"),
		).toBeInTheDocument();
		expect(screen.getByText("見込み 25分")).toBeInTheDocument();
		expect(screen.getByText("見込み 40分")).toBeInTheDocument();
	});

	it("fetches and displays the selected request detail", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url === "/api/work-sharing-requests")
					return jsonResponse([request("request-1", "work-1", 25)]);
				if (url === "/api/works") return jsonResponse(workList);
				if (url === "/api/work-sharing-requests/request-1")
					return jsonResponse(
						detail("request-1", "work-1", 25, "依頼本文です"),
					);
				return jsonResponse({});
			});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await waitFor(() =>
			expect(screen.getByText("依頼本文です")).toBeInTheDocument(),
		);
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/work-sharing-requests/request-1",
		);
	});

	it("shows the session lookup error while keeping the shared request detail", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url === "/api/work-sharing-requests")
				return jsonResponse([request("request-1", "work-1", 25)]);
			if (url === "/api/works") return jsonResponse(workList);
			if (url === "/api/work-sharing-requests/request-1")
				return jsonResponse({
					...detail("request-1", "work-1", 25, "共有依頼の本文です"),
					requestStatus: "shared",
				});
			if (url === "/api/work-sharing-requests/request-1/sessions")
				return jsonResponse({ error: "failed" }, 500);
			return jsonResponse({});
		});

		render(
			<WorkSharingRequestInboxPage selectedWorkSharingRequestId="request-1" />,
		);

		expect(await screen.findByText("共有依頼の本文です")).toBeInTheDocument();
		expect((await screen.findByRole("alert")).textContent).not.toBe("");
		expect(
			screen.queryByRole("button", {
				name: /^(話して共有する|チャットで共有する)$/,
			}),
		).toBeNull();
	});

	it("uses the work name the request response carries for direct-open detail, without the viewer's work list", async () => {
		const workName = "月次決算";
		const workId = "work-1";
		const requestText = `${workName}について、25分の手順を共有してください。`;
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation((input) => {
				const url = String(input);
				if (url === "/api/work-sharing-requests")
					return Promise.resolve(
						jsonResponse([request("request-1", workId, 25)]),
					);
				if (url === "/api/work-sharing-requests/request-1")
					return Promise.resolve(
						jsonResponse(detail("request-1", workId, 25, requestText)),
					);
				return Promise.resolve(jsonResponse({}));
			});

		render(
			<WorkSharingRequestInboxPage
				selectedWorkSharingRequestId="request-1"
				workNameTitles
			/>,
		);
		await waitFor(() =>
			expect(
				screen.getByRole("heading", {
					name: `「${workName}」の手順を共有してください`,
				}),
			).toBeInTheDocument(),
		);
		expect(screen.getByText(requestText)).toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: workId }),
		).not.toBeInTheDocument();
		expect(fetchMock).not.toHaveBeenCalledWith("/api/works");
	});

	it("keeps the work-list title for each request when the skill-map flag is off", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url === "/api/work-sharing-requests")
				return jsonResponse([
					{
						...request("request-1", "work-1", 25),
						workName: "サーバー側の名前",
					},
				]);
			if (url === "/api/works") return jsonResponse(workList);
			return jsonResponse({});
		});

		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		expect(
			screen.queryByText("「サーバー側の名前」の手順を共有してください"),
		).not.toBeInTheDocument();
	});

	it("shows the server work name and does not read the work list when the skill-map flag is on", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url === "/api/work-sharing-requests")
					return jsonResponse([
						{
							...request("request-1", "work-1", 25),
							workName: "サーバー側の名前",
						},
					]);
				if (url === "/api/works") return jsonResponse(workList);
				return jsonResponse({});
			});

		render(<WorkSharingRequestInboxPage workNameTitles />);
		await waitFor(() =>
			expect(
				screen.getByText("「サーバー側の名前」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		expect(
			screen.queryByText("「月次決算」の手順を共有してください"),
		).not.toBeInTheDocument();
		expect(fetchMock).not.toHaveBeenCalledWith("/api/works");
	});

	it("shows an alert when listing requests fails", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			jsonResponse({ error: "failed" }, 500),
		);
		render(<WorkSharingRequestInboxPage />);
		expect(await screen.findByRole("alert")).toBeInTheDocument();
	});

	it.each([
		{
			mode: "voice" as const,
			label: "話して共有する",
			title: "話して共有",
			body: { sharingMode: "voice", sharingMethod: "newScreenShare" },
		},
		{
			mode: "chat" as const,
			label: "チャットで共有する",
			title: "チャットで共有",
			body: { sharingMode: "chat", sharingMethod: "newScreenShare" },
		},
	])(
		"starts $mode sharing with the requested mode",
		async ({ label, title, body }) => {
			const fetchMock = vi
				.spyOn(globalThis, "fetch")
				.mockImplementation(async (input, _init) => {
					const url = String(input);
					if (url === "/api/work-sharing-requests")
						return jsonResponse([request("request-1", "work-1", 25)]);
					if (url === "/api/works") return jsonResponse(workList);
					if (url === "/api/work-sharing-requests/request-1")
						return jsonResponse(detail("request-1", "work-1", 25, "本文"));
					if (url.endsWith("/sessions"))
						return jsonResponse({
							workSharingSessionId: "session-1",
							sharingMode: body.sharingMode,
						});
					return jsonResponse({});
				});
			render(<WorkSharingRequestInboxPage />);
			await waitFor(() =>
				expect(
					screen.getByText("「月次決算」の手順を共有してください"),
				).toBeInTheDocument(),
			);
			fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
			await screen.findByText("本文");
			fireEvent.click(screen.getByRole("button", { name: label }));
			await waitFor(() =>
				expect(
					screen.getByRole("heading", { name: title }),
				).toBeInTheDocument(),
			);
			const sessionCall = fetchMock.mock.calls.find(([input]) =>
				String(input).endsWith("/sessions"),
			);
			expect(sessionCall?.[1]).toEqual(
				expect.objectContaining({ method: "POST", body: JSON.stringify(body) }),
			);
		},
	);

	it("reloads the list and the unhandled count after the sharing ends", async () => {
		let requestStatus: "unanswered" | "shared" = "unanswered";
		const onUnhandledRequestCountChange = vi.fn<(count: number) => void>();
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url === "/api/work-sharing-requests")
				return jsonResponse([
					{ ...request("request-1", "work-1", 25), requestStatus },
				]);
			if (url === "/api/works") return jsonResponse(workList);
			if (url === "/api/work-sharing-requests/request-1")
				return jsonResponse(detail("request-1", "work-1", 25, "本文"));
			if (url.endsWith("/sessions"))
				return jsonResponse({
					workSharingSessionId: "session-1",
					sharingMode: "chat",
					endedAt: null,
				});
			if (url.endsWith("/end")) {
				requestStatus = "shared";
				return jsonResponse({
					workSharingSessionId: "session-1",
					endedAt: "2026-12-24T01:00:00Z",
				});
			}
			return jsonResponse({});
		});
		render(
			<WorkSharingRequestInboxPage
				onUnhandledRequestCountChange={onUnhandledRequestCountChange}
			/>,
		);
		await waitFor(() =>
			expect(onUnhandledRequestCountChange).toHaveBeenLastCalledWith(1),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await screen.findByText("本文");
		fireEvent.change(screen.getByRole("textbox", { name: "返信" }), {
			target: { value: "はい" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		fireEvent.click(
			await screen.findByRole("button", { name: "共有を終える" }),
		);
		await waitFor(() =>
			expect(onUnhandledRequestCountChange).toHaveBeenLastCalledWith(0),
		);
	});

	it("reloads the unhandled count when the opened session has already ended", async () => {
		let requestStatus: "unanswered" | "shared" = "unanswered";
		const onUnhandledRequestCountChange = vi.fn<(count: number) => void>();
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url === "/api/work-sharing-requests")
				return jsonResponse([
					{ ...request("request-1", "work-1", 25), requestStatus },
				]);
			if (url === "/api/works") return jsonResponse(workList);
			if (url === "/api/work-sharing-requests/request-1")
				return jsonResponse(detail("request-1", "work-1", 25, "本文"));
			if (url.endsWith("/sessions")) {
				requestStatus = "shared";
				return jsonResponse({
					workSharingSessionId: "session-1",
					sharingMode: "chat",
					endedAt: "2026-12-24T01:00:00Z",
				});
			}
			return jsonResponse({});
		});
		render(
			<WorkSharingRequestInboxPage
				onUnhandledRequestCountChange={onUnhandledRequestCountChange}
			/>,
		);
		await waitFor(() =>
			expect(onUnhandledRequestCountChange).toHaveBeenLastCalledWith(1),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await screen.findByText("本文");
		fireEvent.change(screen.getByRole("textbox", { name: "返信" }), {
			target: { value: "はい" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await waitFor(() =>
			expect(onUnhandledRequestCountChange).toHaveBeenLastCalledWith(0),
		);
	});

	it("starts chat sharing from the reply form and opens screen 07", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url === "/api/work-sharing-requests")
					return jsonResponse([request("request-1", "work-1", 25)]);
				if (url === "/api/works") return jsonResponse(workList);
				if (url === "/api/work-sharing-requests/request-1")
					return jsonResponse(detail("request-1", "work-1", 25, "本文"));
				if (url.endsWith("/sessions"))
					return jsonResponse({
						workSharingSessionId: "session-1",
						sharingMode: "chat",
					});
				return jsonResponse({});
			});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await screen.findByText("本文");
		fireEvent.change(screen.getByRole("textbox", { name: "返信" }), {
			target: { value: "はい" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "チャットで共有" }),
			).toBeInTheDocument(),
		);
		const sessionCall = fetchMock.mock.calls.find(([input]) =>
			String(input).endsWith("/sessions"),
		);
		expect(sessionCall?.[0]).toBe(
			"/api/work-sharing-requests/request-1/sessions",
		);
		expect(sessionCall?.[1]).toEqual(
			expect.objectContaining({
				method: "POST",
				body: JSON.stringify({
					sharingMode: "chat",
					sharingMethod: "newScreenShare",
				}),
			}),
		);
		const messageCall = fetchMock.mock.calls.find(([input]) =>
			String(input).endsWith("/messages"),
		);
		expect(messageCall?.[0]).toBe(
			"/api/work-sharing-sessions/session-1/messages",
		);
		expect(messageCall?.[1]).toEqual(
			expect.objectContaining({
				method: "POST",
				body: JSON.stringify({ messageText: "はい" }),
			}),
		);
	});

	it("opens screen 07 only after the reply message is sent", async () => {
		let resolveMessage: (response: Response) => void = () => undefined;
		const messageResponse = new Promise<Response>((resolve) => {
			resolveMessage = resolve;
		});
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url === "/api/work-sharing-requests")
					return jsonResponse([request("request-1", "work-1", 25)]);
				if (url === "/api/works") return jsonResponse(workList);
				if (url === "/api/work-sharing-requests/request-1")
					return jsonResponse(detail("request-1", "work-1", 25, "本文"));
				if (url.endsWith("/sessions"))
					return jsonResponse({
						workSharingSessionId: "session-1",
						sharingMode: "chat",
					});
				if (url.endsWith("/messages")) return messageResponse;
				return jsonResponse({});
			});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await screen.findByText("本文");
		fireEvent.change(screen.getByRole("textbox", { name: "返信" }), {
			target: { value: "はい" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await waitFor(() =>
			expect(
				fetchMock.mock.calls.some(([input]) =>
					String(input).endsWith("/messages"),
				),
			).toBe(true),
		);
		expect(
			screen.queryByRole("heading", { name: "チャットで共有" }),
		).not.toBeInTheDocument();
		resolveMessage(jsonResponse({}));
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "チャットで共有" }),
			).toBeInTheDocument(),
		);
	});

	it.each([
		{ label: "spaces", replyText: "   " },
		{ label: "tab and newline", replyText: "\t\n" },
	])(
		"sends nothing when the reply text is whitespace only ($label)",
		async ({ replyText }) => {
			const fetchMock = vi
				.spyOn(globalThis, "fetch")
				.mockImplementation(async (input) => {
					const url = String(input);
					if (url === "/api/work-sharing-requests")
						return jsonResponse([request("request-1", "work-1", 25)]);
					if (url === "/api/works") return jsonResponse(workList);
					if (url === "/api/work-sharing-requests/request-1")
						return jsonResponse(detail("request-1", "work-1", 25, "本文"));
					return jsonResponse({});
				});
			render(<WorkSharingRequestInboxPage />);
			await waitFor(() =>
				expect(
					screen.getByText("「月次決算」の手順を共有してください"),
				).toBeInTheDocument(),
			);
			fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
			await screen.findByText("本文");
			fireEvent.change(screen.getByRole("textbox", { name: "返信" }), {
				target: { value: replyText },
			});
			fireEvent.click(screen.getByRole("button", { name: "送信" }));
			expect(
				fetchMock.mock.calls.some(([input]) =>
					/\/(sessions|messages)$/.test(String(input)),
				),
			).toBe(false);
		},
	);

	it("does not start a session when the reply text is empty", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url === "/api/work-sharing-requests")
					return jsonResponse([request("request-1", "work-1", 25)]);
				if (url === "/api/works") return jsonResponse(workList);
				if (url === "/api/work-sharing-requests/request-1")
					return jsonResponse(detail("request-1", "work-1", 25, "本文"));
				return jsonResponse({});
			});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await screen.findByText("本文");
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		expect(
			fetchMock.mock.calls.some(([input]) =>
				String(input).endsWith("/sessions"),
			),
		).toBe(false);
	});

	it("shows an alert and remains on the inbox when starting fails", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url === "/api/work-sharing-requests")
				return jsonResponse([request("request-1", "work-1", 25)]);
			if (url === "/api/works") return jsonResponse(workList);
			if (url === "/api/work-sharing-requests/request-1")
				return jsonResponse(detail("request-1", "work-1", 25, "本文"));
			if (url.endsWith("/sessions"))
				return jsonResponse({ error: "failed" }, 500);
			return jsonResponse({});
		});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await screen.findByText("本文");
		fireEvent.click(screen.getByRole("button", { name: "話して共有する" }));
		expect(await screen.findByRole("alert")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "依頼" })).toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: "話して共有" }),
		).not.toBeInTheDocument();
	});

	it("sends a reply into an existing voice session and opens screen 07", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				const url = String(input);
				if (url === "/api/work-sharing-requests")
					return jsonResponse([request("request-1", "work-1", 25)]);
				if (url === "/api/works") return jsonResponse(workList);
				if (url === "/api/work-sharing-requests/request-1")
					return jsonResponse(detail("request-1", "work-1", 25, "本文"));
				if (url.endsWith("/sessions") && init?.method === "POST")
					return jsonResponse({ error: "alreadyStarted" }, 409);
				if (url.endsWith("/sessions"))
					return jsonResponse({
						workSharingSessionId: "session-1",
						sharingMode: "voice",
					});
				if (url.endsWith("/messages")) return jsonResponse({});
				return jsonResponse({});
			});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await screen.findByText("本文");
		fireEvent.change(screen.getByRole("textbox", { name: "返信" }), {
			target: { value: "はい" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await waitFor(() =>
			expect(
				fetchMock.mock.calls.some(([input]) =>
					String(input).endsWith("/messages"),
				),
			).toBe(true),
		);
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "話して共有" }),
			).toBeInTheDocument(),
		);
	});

	it("opens the existing voice session when voice sharing returns 409 alreadyStarted", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				const url = String(input);
				if (url === "/api/work-sharing-requests")
					return jsonResponse([request("request-1", "work-1", 25)]);
				if (url === "/api/works") return jsonResponse(workList);
				if (url === "/api/work-sharing-requests/request-1")
					return jsonResponse(detail("request-1", "work-1", 25, "本文"));
				if (url.endsWith("/sessions") && init?.method === "POST")
					return jsonResponse({ error: "alreadyStarted" }, 409);
				if (url.endsWith("/sessions"))
					return jsonResponse({
						workSharingSessionId: "session-1",
						sharingMode: "voice",
					});
				return jsonResponse({});
			});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await screen.findByText("本文");
		fireEvent.click(screen.getByRole("button", { name: "話して共有する" }));
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "話して共有" }),
			).toBeInTheDocument(),
		);
		expect(
			screen.queryByText("Request failed with status 409"),
		).not.toBeInTheDocument();
		expect(
			fetchMock.mock.calls.some(
				([input, init]) =>
					String(input).endsWith("/sessions") && init === undefined,
			),
		).toBe(true);
	});

	it("uses workName from a direct detail response when the work list is unavailable", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url === "/api/work-sharing-requests")
				return jsonResponse([request("request-1", "work-1", 25)]);
			if (url === "/api/works") return jsonResponse({}, 503);
			if (url === "/api/work-sharing-requests/request-1")
				return jsonResponse({
					...detail("request-1", "work-1", 25, "本文"),
					workName: "詳細の作業名",
				});
			return jsonResponse({});
		});
		render(
			<WorkSharingRequestInboxPage selectedWorkSharingRequestId="request-1" />,
		);
		await screen.findByText("本文");
		expect(
			screen.getByRole("heading", {
				name: "「詳細の作業名」の手順を共有してください",
			}),
		).toBeInTheDocument();
	});

	it("shows an error and stays in the inbox when an existing session rejects the reply", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const url = String(input);
			if (url === "/api/work-sharing-requests")
				return jsonResponse([request("request-1", "work-1", 25)]);
			if (url === "/api/works") return jsonResponse(workList);
			if (url === "/api/work-sharing-requests/request-1")
				return jsonResponse(detail("request-1", "work-1", 25, "本文"));
			if (url.endsWith("/sessions") && init?.method === "POST")
				return jsonResponse({ error: "alreadyStarted" }, 409);
			if (url.endsWith("/sessions"))
				return jsonResponse({
					workSharingSessionId: "session-1",
					sharingMode: "voice",
				});
			if (url.endsWith("/messages"))
				return jsonResponse({ error: "sessionEnded" }, 409);
			return jsonResponse({});
		});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await screen.findByText("本文");
		fireEvent.change(screen.getByRole("textbox", { name: "返信" }), {
			target: { value: "はい" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		expect(await screen.findByRole("alert")).toBeInTheDocument();
		expect(screen.getByRole("textbox", { name: "返信" })).toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: "話して共有" }),
		).not.toBeInTheDocument();
	});

	it("sends the reply into an existing chat session and opens screen 07", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url === "/api/work-sharing-requests")
					return jsonResponse([request("request-1", "work-1", 25)]);
				if (url === "/api/works") return jsonResponse(workList);
				if (url === "/api/work-sharing-requests/request-1")
					return jsonResponse(detail("request-1", "work-1", 25, "本文"));
				if (url.endsWith("/sessions"))
					return jsonResponse({
						workSharingSessionId: "session-1",
						sharingMode: "chat",
					});
				return jsonResponse({});
			});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() =>
			expect(
				screen.getByText("「月次決算」の手順を共有してください"),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: /月次決算/ }));
		await screen.findByText("本文");
		fireEvent.change(screen.getByRole("textbox", { name: "返信" }), {
			target: { value: "はい" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "チャットで共有" }),
			).toBeInTheDocument(),
		);
		const messageCall = fetchMock.mock.calls.find(([input]) =>
			String(input).endsWith("/messages"),
		);
		expect(messageCall?.[0]).toBe(
			"/api/work-sharing-sessions/session-1/messages",
		);
		expect(messageCall?.[1]).toEqual(
			expect.objectContaining({
				method: "POST",
				body: JSON.stringify({ messageText: "はい" }),
			}),
		);
	});
});
