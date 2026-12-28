import { describe, expect, it } from "vitest";
import { tokenHash } from "../../application/sessionToken";
import { createD1ViewerResolver } from "./D1ViewerResolver";
import { fakeD1Database } from "./fakeD1Database";

const knownToken = "known-token";
const sessionQuery =
	"SELECT user_id FROM sessions WHERE session_token_hash = ? AND expires_at > ?";
const userQuery = "SELECT * FROM users WHERE user_id = ?";
const userRow = {
	user_id: "user-1",
	tenant_id: "tenant-1",
	display_name: "Alice",
	login_email: "alice@example.com",
	account_status: "active",
};

const requestWithCookie = (cookie: string | undefined): Request =>
	new Request("https://example.test/api/recordings", {
		headers: cookie === undefined ? {} : { cookie },
	});

describe("createD1ViewerResolver", () => {
	it.each([
		{
			label: "no session cookie",
			cookie: undefined,
			expectedUserId: null,
		},
		{
			label: "a cookie without the session entry",
			cookie: "theme=dark",
			expectedUserId: null,
		},
		{
			label: "a session token that no session row holds",
			cookie: "session=unknown-token",
			expectedUserId: null,
		},
		{
			label: "a session token held by a session row",
			cookie: `session=${knownToken}`,
			expectedUserId: "user-1",
		},
	])("resolves the viewer for $label", async ({ cookie, expectedUserId }) => {
		const hash = await tokenHash(knownToken);
		const database = fakeD1Database({
			[sessionQuery]: (values) =>
				values[0] === hash ? [{ user_id: "user-1" }] : [],
			[userQuery]: [userRow],
		});

		const viewer = await createD1ViewerResolver(database)(
			requestWithCookie(cookie),
		);

		expect(viewer?.userId ?? null).toBe(expectedUserId);
	});
});
