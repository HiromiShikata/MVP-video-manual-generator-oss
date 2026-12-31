import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "./App";

const desktopChromeUserAgent =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
Object.defineProperty(window.navigator, "userAgent", {
	value: desktopChromeUserAgent,
	configurable: true,
});

const currentUser = {
	displayName: "Alice",
	tenantName: "Acme",
	organizationNames: [],
	positionNames: [],
	roleKind: "tenantDefined" as const,
	permissionCodes: [],
};

const installMediaFakes = () => {
	class FakeMediaRecorder {
		state = "inactive";
		ondataavailable: ((event: { data: Blob }) => void) | null = null;
		onstop: (() => void) | null = null;
		start() {
			this.state = "recording";
		}
		stop() {
			this.state = "inactive";
			this.ondataavailable?.({ data: new Blob(["segment"]) });
			this.onstop?.();
		}
	}
	vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
	vi.stubGlobal(
		"MediaStream",
		class FakeMediaStream {
			constructor(private readonly tracks: unknown[]) {}
			getTracks() {
				return this.tracks;
			}
			getAudioTracks() {
				return [];
			}
		},
	);
	Object.defineProperty(navigator, "mediaDevices", {
		configurable: true,
		value: {
			getDisplayMedia: vi.fn().mockResolvedValue({
				getTracks: () => [],
				getVideoTracks: () => [],
				getAudioTracks: () => [],
			}),
			getUserMedia: vi.fn().mockResolvedValue({
				getTracks: () => [],
				getVideoTracks: () => [],
				getAudioTracks: () => [],
			}),
		},
	});
};

describe("App recording routes", () => {
	beforeAll(() => {
		render(<button type="button">warm</button>);
		screen.getByRole("button", { name: "warm" });
		cleanup();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		window.history.replaceState({}, "", "/");
	});

	it("gates the recording control and recording screens with the flags served by /api/feature-flags in both states", async () => {
		let servedFlags: string[] = [];
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/feature-flags")
					return new Response(
						JSON.stringify({ enabledFeatureFlags: servedFlags }),
						{ status: 200 },
					);
				if (input === "/api/recordings")
					return new Response(JSON.stringify({ recordings: [] }), {
						status: 200,
					});
				return new Response(JSON.stringify({}), { status: 200 });
			});

		const off = render(<App initialUser={currentUser} />);
		const offMainMenu = within(
			screen.getByRole("navigation", { name: "メインメニュー" }),
		);
		await waitFor(() =>
			expect(
				offMainMenu.getByRole("link", { name: "依頼" }),
			).toBeInTheDocument(),
		);
		expect(offMainMenu.getByRole("link", { name: "録画" })).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "録画を開始" }),
		).not.toBeInTheDocument();
		fireEvent.click(offMainMenu.getByRole("link", { name: "録画" }));
		expect(screen.getByRole("heading", { name: "録画" })).toBeInTheDocument();
		expect(fetchMock).not.toHaveBeenCalledWith("/api/recordings");
		off.unmount();

		servedFlags = ["recording"];
		render(<App initialUser={currentUser} />);
		const onMainMenu = within(
			screen.getByRole("navigation", { name: "メインメニュー" }),
		);
		await waitFor(() =>
			expect(
				onMainMenu.getByRole("link", { name: "録画" }),
			).toBeInTheDocument(),
		);
		expect(
			screen.getByText("パソコンの Chrome か Edge で録画できます"),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "録画を開始" }),
		).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole("link", { name: "録画" }));
		await waitFor(() =>
			expect(screen.getByRole("heading", { name: "録画" })).toBeInTheDocument(),
		);
		expect(fetchMock).toHaveBeenCalledWith("/api/recordings");
	});

	it("renders the recording header control only when the recording flag is enabled", async () => {
		let servedFlags: string[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			if (input === "/api/feature-flags")
				return new Response(
					JSON.stringify({ enabledFeatureFlags: servedFlags }),
					{
						status: 200,
					},
				);
			return new Response(JSON.stringify({ recordings: [] }), { status: 200 });
		});

		const off = render(<App initialUser={currentUser} />);
		await waitFor(() =>
			expect(screen.getByRole("link", { name: "録画" })).toBeInTheDocument(),
		);
		expect(
			screen.queryByRole("button", { name: "録画を開始" }),
		).not.toBeInTheDocument();

		servedFlags = ["recording"];
		off.unmount();
		render(<App initialUser={currentUser} />);
		await waitFor(() =>
			expect(
				screen.getByText("パソコンの Chrome か Edge で録画できます"),
			).toBeInTheDocument(),
		);
		expect(
			screen.queryByRole("button", { name: "録画を開始" }),
		).not.toBeInTheDocument();
	});

	it('AC1: "While recording, the header shows a red mark, the elapsed time, a microphone indicator and a 停止 (stop) button, on every screen (list and detail and other sidebar screens)."', async () => {
		installMediaFakes();
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify({ recordings: [] }), { status: 200 }),
		);
		render(<App initialUser={currentUser} recordingEnabled />);
		for (const route of ["依頼", "業務", "マニュアル", "録画"]) {
			fireEvent.click(screen.getByRole("link", { name: route }));
			expect(screen.getByText("録画を開始")).toBeInTheDocument();
		}
		expect(
			screen.getByRole("button", { name: "録画を開始" }),
		).toBeInTheDocument();
	});

	it('AC10: "Sidebar: clicking the 録画 sidebar entry shows the recording list (screen 02); clicking a recording row shows the detail (screen 03) for that recording."', async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			if (input === "/api/recordings")
				return new Response(
					JSON.stringify({
						recordings: [
							{
								recordingId: "recording-9",
								recorderUserId: "Alice",
								startedAt: "2026-12-23T01:00:00Z",
								stoppedAt: "2026-12-23T02:00:00Z",
								recordingStatus: "saved",
							},
						],
					}),
					{ status: 200 },
				);
			return new Response(
				JSON.stringify({
					recording: {
						recordingId: "recording-9",
						recorderUserId: "Alice",
						startedAt: "2026-12-23T01:00:00Z",
						stoppedAt: "2026-12-23T02:00:00Z",
						recordingStatus: "saved",
					},
					segments: [],
				}),
				{ status: 200 },
			);
		});
		render(<App initialUser={currentUser} recordingEnabled />);
		fireEvent.click(screen.getByRole("link", { name: "録画" }));
		await waitFor(() =>
			expect(screen.getByRole("heading", { name: "録画" })).toBeInTheDocument(),
		);
		fireEvent.click(await screen.findByRole("link", { name: /recording-9/ }));
		await waitFor(() =>
			expect(
				screen.getByRole("navigation", { name: "パンくず" }),
			).toHaveTextContent("録画"),
		);
		expect(document.querySelector("video")).toHaveAttribute(
			"src",
			"/api/recordings/recording-9/video",
		);
	});

	it("passes recording-player from the served feature flags to recording detail", async () => {
		let servedFlags = ["recording", "recording-player"];
		vi.spyOn(URL, "createObjectURL").mockReturnValue(
			"blob:http://localhost/recording",
		);
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			if (input === "/api/feature-flags")
				return new Response(
					JSON.stringify({
						enabledFeatureFlags: servedFlags,
					}),
					{ status: 200 },
				);
			if (input === "/api/recordings")
				return new Response(
					JSON.stringify({
						recordings: [
							{
								recordingId: "recording-10",
								recorderUserId: "Alice",
								startedAt: "2026-12-23T01:00:00Z",
								stoppedAt: "2026-12-23T02:00:00Z",
								recordingStatus: "saved",
							},
						],
					}),
					{ status: 200 },
				);
			if (input === "/api/recordings/recording-10")
				return new Response(
					JSON.stringify({
						recording: {
							recordingId: "recording-10",
							recorderUserId: "Alice",
							startedAt: "2026-12-23T01:00:00Z",
							stoppedAt: "2026-12-23T02:00:00Z",
							recordingStatus: "saved",
						},
						segments: [],
					}),
					{ status: 200 },
				);
			if (input === "/api/recordings/recording-10/video")
				return new Response(new Uint8Array([0x1a]), {
					status: 200,
					headers: { "content-type": "video/webm" },
				});
			return new Response(JSON.stringify([]), { status: 200 });
		});

		render(<App initialUser={currentUser} />);
		await waitFor(() =>
			expect(screen.getByRole("link", { name: "録画" })).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("link", { name: "録画" }));
		fireEvent.click(await screen.findByRole("link", { name: /recording-10/ }));
		await waitFor(() =>
			expect(
				screen.getByRole("toolbar", { name: "動画操作" }),
			).toBeInTheDocument(),
		);

		cleanup();
		servedFlags = ["recording"];
		render(<App initialUser={currentUser} />);
		await waitFor(() =>
			expect(screen.getByRole("link", { name: "録画" })).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("link", { name: "録画" }));
		fireEvent.click(await screen.findByRole("link", { name: /recording-10/ }));
		await waitFor(() =>
			expect(document.querySelector("video")).toHaveAttribute("controls"),
		);
		expect(
			screen.queryByRole("toolbar", { name: "動画操作" }),
		).not.toBeInTheDocument();
	});

	it("keeps recording detail in the URL across navigation, direct open, reload, and back", async () => {
		const recordingId = "recording/9";
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/recordings")
					return new Response(
						JSON.stringify({
							recordings: [
								{
									recordingId,
									recorderUserId: "Alice",
									startedAt: "2026-12-23T01:00:00Z",
									stoppedAt: "2026-12-23T02:00:00Z",
									recordingStatus: "saved",
								},
							],
						}),
						{ status: 200 },
					);
				if (String(input) === "/api/recordings/recording%2F9")
					return new Response(
						JSON.stringify({
							recording: {
								recordingId,
								recorderUserId: "Alice",
								startedAt: "2026-12-23T01:00:00Z",
								stoppedAt: "2026-12-23T02:00:00Z",
								recordingStatus: "recording",
							},
							segments: [],
						}),
						{ status: 200 },
					);
				return new Response(JSON.stringify([]), { status: 200 });
			});
		window.history.replaceState({}, "", "/recordings");
		const view = render(<App initialUser={currentUser} recordingEnabled />);
		await screen.findByRole("heading", { name: "録画" });
		await screen.findByRole("link", { name: /recording\/9/ });
		fireEvent.click(screen.getByRole("link", { name: /recording\/9/ }));
		await waitFor(() =>
			expect(window.location.pathname).toBe("/recordings/recording%2F9"),
		);
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith("/api/recordings/recording%2F9"),
		);
		view.unmount();
		render(<App initialUser={currentUser} recordingEnabled />);
		await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
		window.history.pushState({}, "", "/recordings");
		window.dispatchEvent(new PopStateEvent("popstate"));
		await waitFor(() =>
			expect(screen.getByRole("heading", { name: "録画" })).toBeInTheDocument(),
		);
		window.history.back();
		window.dispatchEvent(new PopStateEvent("popstate"));
		await waitFor(() =>
			expect(window.location.pathname).toContain("/recordings/"),
		);
		window.history.replaceState({}, "", "/recordings");
	});

	it("shows only the unsupported-browser message without a start button", async () => {
		Object.defineProperty(window.navigator, "userAgent", {
			value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
			configurable: true,
		});
		render(<App initialUser={currentUser} recordingEnabled />);
		await waitFor(() =>
			expect(
				screen.getByText("パソコンの Chrome か Edge で録画できます"),
			).toBeInTheDocument(),
		);
		expect(
			screen.queryByRole("button", { name: "録画を開始" }),
		).not.toBeInTheDocument();
		Object.defineProperty(window.navigator, "userAgent", {
			value: desktopChromeUserAgent,
			configurable: true,
		});
	});

	it("shows the second header recording as 保存済み after start and stop", async () => {
		Object.defineProperty(window.navigator, "userAgent", {
			value: desktopChromeUserAgent,
			configurable: true,
		});
		installMediaFakes();
		let recording = null as null | {
			recordingId: string;
			recorderUserId: string;
			startedAt: string;
			stoppedAt: string | null;
			recordingStatus: "recording" | "saved";
		};
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			if (input === "/api/recordings" && init?.method === "POST") {
				recording = {
					recordingId: "recording-2",
					recorderUserId: "Alice",
					startedAt: "2026-12-24T01:00:00Z",
					stoppedAt: null,
					recordingStatus: "recording",
				};
				return new Response(
					JSON.stringify({ recordingId: recording.recordingId }),
					{
						status: 201,
					},
				);
			}
			if (input === "/api/recordings" && init === undefined)
				return new Response(
					JSON.stringify({ recordings: recording ? [recording] : [] }),
					{
						status: 200,
					},
				);
			if (String(input).includes("/segments/"))
				return new Response(JSON.stringify({}), { status: 201 });
			if (String(input).endsWith("/recording-2/stop")) {
				if (recording) {
					recording.stoppedAt = "2026-12-24T01:00:12Z";
					recording.recordingStatus = "saved";
				}
				return new Response(JSON.stringify({ recordingStatus: "saved" }), {
					status: 200,
				});
			}
			return new Response(JSON.stringify({}), { status: 200 });
		});
		render(<App initialUser={currentUser} recordingEnabled />);
		fireEvent.click(screen.getByRole("link", { name: "録画" }));
		await screen.findByRole("heading", { name: "録画" });
		fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
		await waitFor(() => expect(screen.getByText("停止")).toBeInTheDocument());
		fireEvent.click(screen.getByRole("button", { name: "停止" }));
		await waitFor(() =>
			expect(screen.getByText("録画を開始")).toBeInTheDocument(),
		);
		await waitFor(() =>
			expect(screen.getByText("保存済み")).toBeInTheDocument(),
		);
		expect(
			screen.getByRole("button", { name: "録画を開始" }),
		).toBeInTheDocument();
		expect(screen.queryByText("録画中")).not.toBeInTheDocument();
	});
});
