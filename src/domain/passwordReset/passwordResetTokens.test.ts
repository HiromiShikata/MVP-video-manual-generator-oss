import { describe, expect, it } from "vitest";
import {
	createPasswordResetToken,
	hashEmailAddress,
	hashOneTimeToken,
} from "./passwordResetTokens";

describe("password reset token helpers", () => {
	it("creates a 32-byte lowercase hex token and hashes it", async () => {
		const token = createPasswordResetToken();
		expect(token).toMatch(/^[0-9a-f]{64}$/);
		expect(await hashOneTimeToken(token)).toMatch(/^[0-9a-f]{64}$/);
		expect(await hashOneTimeToken(token)).not.toBe(token);
	});

	it("normalizes email before hashing", async () => {
		expect(await hashEmailAddress("  User@Example.COM ")).toBe(
			await hashEmailAddress("user@example.com"),
		);
	});
});
