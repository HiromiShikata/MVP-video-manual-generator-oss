import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./hashPassword";

describe("password hashing", () => {
	it("hashes passwords with a salt and verifies only the original password", async () => {
		const password = "correct horse battery staple";
		const firstHash = await hashPassword(password);
		const secondHash = await hashPassword(password);
		expect(firstHash).not.toBe(password);
		expect(secondHash).not.toBe(password);
		expect(secondHash).not.toBe(firstHash);
		expect(await verifyPassword({ password, passwordHash: firstHash })).toBe(
			true,
		);
		expect(
			await verifyPassword({
				password: "wrong password",
				passwordHash: firstHash,
			}),
		).toBe(false);
	});

	it.each([
		{ password: "password", passwordHash: "password", expected: false },
		{ password: "different", passwordHash: "password", expected: false },
	])(
		"rejects a salt-less string: $password",
		async ({ password, passwordHash, expected }) => {
			expect(await verifyPassword({ password, passwordHash })).toBe(expected);
		},
	);
});
