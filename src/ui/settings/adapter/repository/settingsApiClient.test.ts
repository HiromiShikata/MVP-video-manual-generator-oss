import { afterEach, describe, expect, it, vi } from "vitest";
import {
	fetchSettings,
	saveDisplayName,
	savePassword,
	saveTenantName,
	signOut,
} from "./settingsApiClient";

describe("settings API client", () => {
	afterEach(() => vi.unstubAllGlobals());

	it("ends the session with a DELETE to the sessions route", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValue(new Response(null, { status: 204 }));
		vi.stubGlobal("fetch", fetchMock);
		await signOut();
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/sessions",
			expect.objectContaining({ method: "DELETE" }),
		);
	});

	it("reports a refused sign-out with its status", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
		);
		await expect(signOut()).rejects.toMatchObject({ status: 500 });
	});

	it("fetches settings with credentials", async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: vi
				.fn()
				.mockResolvedValue({ displayName: "Alice", tenantName: null }),
		});
		vi.stubGlobal("fetch", fetchMock);
		expect(await fetchSettings()).toEqual({
			displayName: "Alice",
			tenantName: null,
		});
		expect(fetchMock).toHaveBeenCalledWith("/api/settings", {
			credentials: "include",
		});
	});

	it.each([
		{
			name: "display name",
			call: () => saveDisplayName("Alice"),
			path: "/api/settings/display-name",
			body: { displayName: "Alice" },
		},
		{
			name: "password",
			call: () =>
				savePassword({ currentPassword: "old", newPassword: "new-password" }),
			path: "/api/settings/password",
			body: { currentPassword: "old", newPassword: "new-password" },
		},
		{
			name: "tenant name",
			call: () => saveTenantName("Tenant"),
			path: "/api/settings/tenant-name",
			body: { tenantName: "Tenant" },
		},
	])(
		"saves the $name as JSON with credentials",
		async ({ call, path, body }) => {
			const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: vi.fn() });
			vi.stubGlobal("fetch", fetchMock);
			await call();
			expect(fetchMock).toHaveBeenCalledWith(path, {
				method: "PUT",
				headers: { "content-type": "application/json" },
				credentials: "include",
				body: JSON.stringify(body),
			});
		},
	);

	it("maps a known and unknown save error", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: false,
				json: vi.fn().mockResolvedValue({ error: "forbidden" }),
			})
			.mockResolvedValueOnce({
				ok: false,
				json: vi.fn().mockResolvedValue({ error: "other" }),
			});
		vi.stubGlobal("fetch", fetchMock);
		expect(await saveTenantName("Tenant")).toEqual({
			ok: false,
			errorCode: "forbidden",
		});
		expect(await saveTenantName("Tenant")).toEqual({
			ok: false,
			errorCode: "unknown",
		});
	});
});
