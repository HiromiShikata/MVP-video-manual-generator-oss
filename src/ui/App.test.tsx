import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { CurrentUser } from "./currentUser";

afterEach(() => {
	vi.restoreAllMocks();
});

vi.mock("./manual", () => ({
	ManualPage: () => (
		<nav aria-label="マニュアル一覧">
			<button type="button">Monthly report</button>
		</nav>
	),
}));

describe("application root", () => {
	it("opens the manual list from the sidebar for a logged-in user", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (String(input).endsWith("/api/manuals"))
					return Response.json([
						{
							manualId: "manual-1",
							workId: "work-1",
							workName: "Monthly report",
						},
					]);
				return Response.json({
					user: {
						displayName: "Alice",
						tenantName: "Acme",
						organizationNames: [],
						positionNames: [],
						roleKind: "tenantDefined",
						permissionCodes: [],
					},
				});
			});
		render(
			<App
				manualEnabled={true}
				initialUser={{
					displayName: "Alice",
					tenantName: "Acme",
					organizationNames: [],
					positionNames: [],
					roleKind: "tenantDefined",
					permissionCodes: [],
				}}
			/>,
		);
		fireEvent.click(screen.getByRole("link", { name: "マニュアル" }));
		await waitFor(() =>
			expect(
				screen.getByRole("navigation", { name: "マニュアル一覧" }),
			).toBeInTheDocument(),
		);
		expect(
			screen.getByRole("button", { name: "Monthly report" }),
		).toBeInTheDocument();
		fetchMock.mockRestore();
	});

	it("renders the manual screen from flags loaded after login", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/feature-flags")
					return Response.json({ enabledFeatureFlags: ["manual"] });
				return Response.json({
					user: {
						displayName: "Alice",
						tenantName: "Acme",
						organizationNames: [],
						positionNames: [],
						roleKind: "tenantDefined",
						permissionCodes: [],
					},
				});
			});
		render(<App />);
		await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
		fireEvent.click(screen.getByRole("link", { name: "マニュアル" }));
		await waitFor(() =>
			expect(
				screen.getByRole("navigation", { name: "マニュアル一覧" }),
			).toBeInTheDocument(),
		);
		expect(
			fetchMock.mock.calls.filter(([input]) => input === "/api/feature-flags"),
		).toHaveLength(1);
	});

	it("keeps the manual route heading without loading manuals when disabled", async () => {
		const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
			Response.json({
				user: {
					displayName: "Alice",
					tenantName: "Acme",
					organizationNames: [],
					positionNames: [],
					roleKind: "tenantDefined",
					permissionCodes: [],
				},
			}),
		);
		render(
			<App
				manualEnabled={false}
				initialUser={{
					displayName: "Alice",
					tenantName: "Acme",
					organizationNames: [],
					positionNames: [],
					roleKind: "tenantDefined",
					permissionCodes: [],
				}}
			/>,
		);
		fireEvent.click(screen.getByRole("link", { name: "マニュアル" }));
		await waitFor(() =>
			expect(screen.getByRole("heading", { name: "マニュアル" })).toBeVisible(),
		);
		expect(
			screen.queryByRole("navigation", { name: "マニュアル一覧" }),
		).toBeNull();
		expect(fetchMock).not.toHaveBeenCalledWith("/api/manuals");
		fetchMock.mockRestore();
	});

	it.each([
		{ status: 401, expected: "ログイン", absent: "Alice" },
		{ status: 200, expected: "Alice", absent: "ログイン" },
	])(
		"renders the correct screen for /api/me status $status",
		async ({ status, expected, absent }) => {
			const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
				new Response(
					status === 200
						? JSON.stringify({
								user: {
									displayName: "Alice",
									tenantName: "Acme",
									organizationNames: [],
									positionNames: [],
									roleKind: "tenantDefined",
									permissionCodes: [],
								},
							})
						: JSON.stringify({ error: "unauthenticated" }),
					{ status },
				),
			);
			render(<App />);
			await waitFor(() =>
				expect(screen.getByText(expected)).toBeInTheDocument(),
			);
			expect(screen.queryByText(absent)).not.toBeInTheDocument();
			expect(fetchMock).toHaveBeenCalledWith("/api/me");
			fetchMock.mockRestore();
		},
	);

	it("renders the login page when the session check fails on the network", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockRejectedValue(new TypeError("Failed to fetch"));

		render(<App />);
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "AIマニュアル自動作成" }),
			).toBeInTheDocument(),
		);
		expect(
			screen.getByRole("button", { name: "ログイン" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("navigation", { name: "メインメニュー" }),
		).not.toBeInTheDocument();
		expect(fetchMock).toHaveBeenCalledWith("/api/me");
		fetchMock.mockRestore();
	});
});

const administrator: CurrentUser = {
	displayName: "Alice",
	tenantName: "Acme",
	organizationNames: [],
	positionNames: [],
	roleKind: "tenantAdministrator",
	permissionCodes: [],
};

const screenRoutes = [
	{ path: "/requests", label: "依頼", primary: true },
	{ path: "/recordings", label: "録画", primary: true },
	{ path: "/works", label: "業務", primary: true },
	{ path: "/manuals", label: "マニュアル", primary: true },
	{ path: "/users", label: "ユーザー", primary: false },
	{ path: "/organizations", label: "組織", primary: false },
	{ path: "/positions", label: "役職", primary: false },
	{ path: "/roles", label: "ロール", primary: false },
];

const currentLinkNames = (): string[] =>
	screen
		.getAllByRole("link")
		.filter((link) => link.getAttribute("aria-current") === "page")
		.map((link) => link.textContent);

describe("URL-addressed screens", () => {
	beforeEach(() => {
		vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
	});

	afterEach(() => {
		vi.restoreAllMocks();
		window.history.pushState({}, "", "/");
	});

	it.each(screenRoutes)(
		"shows the $label screen on the first render when opened at $path",
		({ path, label }) => {
			window.history.pushState({}, "", path);

			render(<App initialUser={administrator} />);

			expect(currentLinkNames()).toEqual([label]);
		},
	);

	it.each(screenRoutes.filter((route) => route.primary))(
		"shows $label as the main heading when opened at $path",
		({ path, label }) => {
			window.history.pushState({}, "", path);

			render(<App initialUser={administrator} />);

			expect(
				screen.getByRole("heading", { level: 1, name: label }),
			).toBeInTheDocument();
		},
	);

	it.each([{ path: "/" }, { path: "/no-such-screen" }])(
		"normalises $path to /requests and shows the 依頼 screen",
		({ path }) => {
			window.history.pushState({}, "", path);

			render(<App initialUser={administrator} />);

			expect(window.location.pathname).toBe("/requests");
			expect(currentLinkNames()).toEqual(["依頼"]);
		},
	);

	it("changes the path to /recordings when the 録画 menu link is clicked", () => {
		window.history.pushState({}, "", "/requests");
		render(<App initialUser={administrator} />);

		fireEvent.click(screen.getByRole("link", { name: "録画" }));

		expect(window.location.pathname).toBe("/recordings");
		expect(window.location.hash).toBe("");
		expect(currentLinkNames()).toEqual(["録画"]);
		expect(
			screen.getByRole("heading", { level: 1, name: "録画" }),
		).toBeInTheDocument();
	});

	it("follows the restored path when popstate is dispatched", () => {
		window.history.pushState({}, "", "/requests");
		render(<App initialUser={administrator} />);
		fireEvent.click(screen.getByRole("link", { name: "録画" }));
		expect(window.location.pathname).toBe("/recordings");

		window.history.pushState({}, "", "/manuals");
		act(() => {
			window.dispatchEvent(new PopStateEvent("popstate"));
		});

		expect(window.location.pathname).toBe("/manuals");
		expect(currentLinkNames()).toEqual(["マニュアル"]);
		expect(
			screen.getByRole("heading", { level: 1, name: "マニュアル" }),
		).toBeInTheDocument();
	});
});

describe("sharing request navigation", () => {
	const signedInUser = {
		displayName: "Alice",
		tenantName: "Acme",
		organizationNames: [],
		positionNames: [],
		roleKind: "tenantDefined" as const,
		permissionCodes: [],
	};

	it("loads sharing requests on the signed-in default route", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response("[]"));
		render(<App initialUser={signedInUser} workSharingEnabled={true} />);
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith("/api/work-sharing-requests"),
		);
	});

	it("loads the feature flags for a signed-in user when the prop is omitted", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/feature-flags")
					return new Response(
						JSON.stringify({ enabledFeatureFlags: ["work-sharing"] }),
					);
				return new Response("[]");
			});
		render(<App initialUser={signedInUser} />);
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith("/api/feature-flags"),
		);
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith("/api/work-sharing-requests"),
		);
		expect(
			fetchMock.mock.calls.filter(([input]) => input === "/api/feature-flags"),
		).toHaveLength(1);
	});

	it("keeps the 依頼 route as the main screen when the feature flag is off", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/feature-flags")
					return new Response(JSON.stringify({ enabledFeatureFlags: [] }));
				return new Response("[]");
			});
		render(<App initialUser={signedInUser} />);
		await waitFor(() =>
			expect(screen.getByRole("heading", { name: "依頼" })).toBeInTheDocument(),
		);
		expect(fetchMock).not.toHaveBeenCalledWith("/api/work-sharing-requests");
	});

	it("keeps sharing off and logs when loading feature flags fails", async () => {
		const error = new TypeError("Failed to fetch feature flags");
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/feature-flags") throw error;
				return new Response("[]");
			});
		render(<App initialUser={signedInUser} />);
		await waitFor(() => expect(consoleError).toHaveBeenCalledWith(error));
		expect(screen.getByRole("heading", { name: "依頼" })).toBeInTheDocument();
		expect(fetchMock).not.toHaveBeenCalledWith("/api/work-sharing-requests");
	});

	it("loads sharing requests when navigating from another menu item", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response("[]"));
		render(<App initialUser={signedInUser} workSharingEnabled={true} />);
		fireEvent.click(screen.getByRole("link", { name: "録画" }));
		fireEvent.click(screen.getByRole("link", { name: "依頼" }));
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith("/api/work-sharing-requests"),
		);
	});

	it.each([
		{ workSharingEnabled: false, expectedRequestLoaded: false },
		{ workSharingEnabled: true, expectedRequestLoaded: true },
	])(
		"loads sharing requests on the 依頼 route only when the flag is $workSharingEnabled",
		async ({ workSharingEnabled, expectedRequestLoaded }) => {
			const fetchMock = vi
				.spyOn(globalThis, "fetch")
				.mockResolvedValue(new Response("[]"));
			render(
				<App
					initialUser={signedInUser}
					workSharingEnabled={workSharingEnabled}
				/>,
			);
			fireEvent.click(screen.getByRole("link", { name: "録画" }));
			fireEvent.click(screen.getByRole("link", { name: "依頼" }));
			expect(
				await screen.findByRole("heading", { name: "依頼" }),
			).toBeInTheDocument();
			await waitFor(() =>
				expect(
					fetchMock.mock.calls.some(
						([input]) => input === "/api/work-sharing-requests",
					),
				).toBe(expectedRequestLoaded),
			);
			fetchMock.mockRestore();
		},
	);
});

describe("work list navigation", () => {
	const signedInUser = {
		displayName: "Alice",
		tenantName: "Acme",
		organizationNames: [],
		positionNames: [],
		roleKind: "tenantDefined" as const,
		permissionCodes: [],
	};

	afterEach(() => {
		window.history.pushState({}, "", "/");
	});

	it("renders the work list after navigating to 業務 when the flag is enabled", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/feature-flags") {
					return new Response(
						JSON.stringify({ enabledFeatureFlags: ["work-list"] }),
					);
				}
				if (input === "/api/works") {
					return new Response(
						JSON.stringify({
							status: "pending",
							recordedDayCount: 2,
							requiredDayCount: 3,
						}),
					);
				}
				return new Response("[]");
			});

		render(<App initialUser={signedInUser} />);
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith("/api/feature-flags"),
		);
		fireEvent.click(screen.getByRole("link", { name: "業務" }));

		expect(await screen.findByText("2 / 3日")).toBeInTheDocument();
		expect(
			await screen.findByRole("heading", { name: "業務" }),
		).toBeInTheDocument();
		expect(fetchMock).toHaveBeenCalledWith("/api/works");
	});

	it("renders the work list on a direct /works path when the flag is enabled", async () => {
		window.history.pushState({}, "", "/works");
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/feature-flags") {
					return new Response(
						JSON.stringify({ enabledFeatureFlags: ["work-list"] }),
					);
				}
				if (input === "/api/works") {
					return new Response(
						JSON.stringify({
							status: "pending",
							recordedDayCount: 2,
							requiredDayCount: 3,
						}),
					);
				}
				return new Response("[]");
			});

		render(<App initialUser={signedInUser} />);

		expect(await screen.findByText("2 / 3日")).toBeInTheDocument();
		expect(
			await screen.findByRole("heading", { name: "業務" }),
		).toBeInTheDocument();
		expect(fetchMock).toHaveBeenCalledWith("/api/works");
	});

	it("keeps 業務 as the placeholder and does not request the work list when the flag is off", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/feature-flags") {
					return new Response(JSON.stringify({ enabledFeatureFlags: [] }));
				}
				return new Response("[]");
			});

		render(<App initialUser={signedInUser} />);
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith("/api/feature-flags"),
		);
		fireEvent.click(screen.getByRole("link", { name: "業務" }));

		expect(
			await screen.findByRole("heading", { name: "業務" }),
		).toBeInTheDocument();
		expect(fetchMock).not.toHaveBeenCalledWith("/api/works");
	});

	it("keeps 業務 as the placeholder and logs when loading feature flags fails", async () => {
		const error = new TypeError("Failed to fetch feature flags");
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/feature-flags") throw error;
				return new Response("[]");
			});
		window.history.pushState({}, "", "/works");

		render(<App initialUser={signedInUser} />);

		await waitFor(() => expect(consoleError).toHaveBeenCalledWith(error));
		expect(
			await screen.findByRole("heading", { name: "業務" }),
		).toBeInTheDocument();
		expect(fetchMock).not.toHaveBeenCalledWith("/api/works");
	});
});

describe("sign-in with feature flags read before login", () => {
	const signedInUser = {
		displayName: "Alice",
		tenantName: "Acme",
		organizationNames: [],
		positionNames: [],
		roleKind: "tenantDefined" as const,
		permissionCodes: [],
	};

	afterEach(() => {
		window.history.replaceState({}, "", "/");
	});

	it("signs in unchanged and sends only the session and flag requests when password-reset is off", async () => {
		const requestedUrls: string[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			requestedUrls.push(url);
			if (url === "/api/me") return new Response("", { status: 401 });
			if (url === "/api/feature-flags")
				return Response.json({ enabledFeatureFlags: ["manual"] });
			if (url === "/api/sessions")
				return Response.json({ user: signedInUser }, { status: 201 });
			return new Response("[]");
		});
		render(<App />);
		await waitFor(() => expect(requestedUrls).toContain("/api/feature-flags"));
		expect(
			screen.queryByRole("link", { name: "パスワードを忘れた場合" }),
		).not.toBeInTheDocument();
		fireEvent.change(await screen.findByLabelText("メールアドレス"), {
			target: { value: "alice@example.test" },
		});
		fireEvent.change(screen.getByLabelText("パスワード"), {
			target: { value: "password" },
		});
		fireEvent.click(screen.getByRole("button", { name: "ログイン" }));
		await screen.findByText("Alice");
		expect([...requestedUrls].sort()).toEqual([
			"/api/feature-flags",
			"/api/me",
			"/api/sessions",
		]);
	});

	it("keeps the sign-in form on /password-reset when password-reset is off", async () => {
		window.history.replaceState({}, "", "/password-reset");
		const requestedUrls: string[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			requestedUrls.push(url);
			if (url === "/api/me") return new Response("", { status: 401 });
			if (url === "/api/feature-flags")
				return Response.json({ enabledFeatureFlags: [] });
			return new Response("[]");
		});
		render(<App />);
		await waitFor(() => expect(requestedUrls).toContain("/api/feature-flags"));
		expect(
			await screen.findByRole("button", { name: "ログイン" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "メールを送信" }),
		).not.toBeInTheDocument();
		expect(requestedUrls).not.toContain("/api/password-reset-requests");
	});

	it.each([
		{ enabledFeatureFlags: [], expectedLinkCount: 0 },
		{ enabledFeatureFlags: ["password-reset"], expectedLinkCount: 1 },
	])(
		"shows the reset link before login only when password-reset is enabled ($enabledFeatureFlags)",
		async ({ enabledFeatureFlags, expectedLinkCount }) => {
			vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
				if (input === "/api/me") return new Response("", { status: 401 });
				if (input === "/api/feature-flags")
					return Response.json({ enabledFeatureFlags });
				return new Response("[]");
			});
			render(<App />);
			await waitFor(() =>
				expect(
					screen.queryAllByRole("link", { name: "パスワードを忘れた場合" }),
				).toHaveLength(expectedLinkCount),
			);
		},
	);
});
