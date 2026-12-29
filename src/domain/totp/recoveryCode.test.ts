import { describe, expect, it } from "vitest";
import { generateRecoveryCodes, hashRecoveryCode } from "./recoveryCode";

describe("recovery codes", () => {
	it("generates ten distinct xxxxx-xxxxx codes", () => {
		const codes = generateRecoveryCodes();

		expect(codes).toHaveLength(10);
		expect(new Set(codes)).toHaveLength(10);
		for (const code of codes) expect(code).toMatch(/^[a-z0-9]{5}-[a-z0-9]{5}$/);
	});

	it("hashes equivalent case, spacing, and hyphen forms identically", async () => {
		const canonicalHash = await hashRecoveryCode("AbC12-de345");

		expect(await hashRecoveryCode("abc12de345")).toBe(canonicalHash);
		expect(await hashRecoveryCode(" A B C 1 2 - D E 3 4 5 ")).toBe(
			canonicalHash,
		);
		expect(await hashRecoveryCode("abc12-de346")).not.toBe(canonicalHash);
	});
});
