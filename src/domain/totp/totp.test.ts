import { describe, expect, it } from "vitest";
import {
	buildTotpAuthUri,
	findMatchingTotpTimeStep,
	generateTotpCode,
} from "./totp";

const base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const encodeBase32 = (value: string) => {
	let bitBuffer = 0;
	let bitCount = 0;
	let encoded = "";
	for (const byte of new TextEncoder().encode(value)) {
		bitBuffer = (bitBuffer << 8) | byte;
		bitCount += 8;
		while (bitCount >= 5) {
			bitCount -= 5;
			encoded += base32Alphabet[(bitBuffer >> bitCount) & 31];
		}
	}
	if (bitCount > 0) {
		encoded += base32Alphabet[(bitBuffer << (5 - bitCount)) & 31];
	}
	return encoded;
};

const rfcSeed = encodeBase32("12345678901234567890");

describe("TOTP", () => {
	it.each([
		[59_000, "287082"],
		[1_111_111_109_000, "081804"],
		[1_111_111_111_000, "050471"],
		[1_234_567_890_000, "005924"],
		[2_000_000_000_000, "279037"],
		[20_000_000_000_000, "353130"],
	])("generates the RFC 6238 SHA-1 vector at %s", async (time, code) => {
		expect(await generateTotpCode(rfcSeed, time)).toBe(code);
	});

	it("matches only the current time step and its adjacent steps", async () => {
		const time = 1_111_111_110_000;
		const currentCode = await generateTotpCode(rfcSeed, time);
		const previousCode = await generateTotpCode(rfcSeed, time - 30_000);
		const nextCode = await generateTotpCode(rfcSeed, time + 30_000);

		expect(await findMatchingTotpTimeStep(rfcSeed, currentCode, time)).toBe(
			37_037_037,
		);
		expect(await findMatchingTotpTimeStep(rfcSeed, previousCode, time)).toBe(
			37_037_036,
		);
		expect(await findMatchingTotpTimeStep(rfcSeed, nextCode, time)).toBe(
			37_037_038,
		);
		expect(await findMatchingTotpTimeStep(rfcSeed, "000000", time)).toBeNull();
	});

	it("builds an otpauth URI with issuer and account", () => {
		expect(
			buildTotpAuthUri({
				issuer: "MVP Video Manual Generator",
				accountName: "alice@example.com",
				secretBase32: rfcSeed,
			}),
		).toBe(
			`otpauth://totp/MVP%20Video%20Manual%20Generator%3Aalice%40example.com?secret=${rfcSeed}&issuer=MVP%20Video%20Manual%20Generator`,
		);
	});
});
