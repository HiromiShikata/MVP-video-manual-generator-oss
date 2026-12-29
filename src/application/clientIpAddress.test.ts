import { describe, expect, it } from "vitest";
import { clientIpAddressOf } from "./clientIpAddress";

describe("clientIpAddressOf", () => {
	it.each([
		["cf-connecting-ip value", "203.0.113.8", "203.0.113.8"],
		["missing header", null, null],
		["empty header", "", null],
	])("returns $0", (_label, value, expected) => {
		const request = new Request(
			"https://example.test",
			value === null ? {} : { headers: { "cf-connecting-ip": value } },
		);
		expect(clientIpAddressOf(request)).toBe(expected);
	});
});
