import { readFileSync } from "node:fs";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";

describe("password reset feature flags", () => {
	it("enables both flags only in top-level and staging variables", () => {
		const config = parse(readFileSync("wrangler.toml", "utf8")) as {
			vars: { FEATURE_FLAGS: string };
			env: {
				staging: { vars: { FEATURE_FLAGS: string } };
				production: { vars: { FEATURE_FLAGS: string } };
			};
		};
		for (const value of [
			config.vars.FEATURE_FLAGS,
			config.env.staging.vars.FEATURE_FLAGS,
		]) {
			expect(value).toContain("password-reset");
			expect(value).toContain("error-notification");
		}
		expect(config.env.production.vars.FEATURE_FLAGS).not.toContain(
			"password-reset",
		);
		expect(config.env.production.vars.FEATURE_FLAGS).not.toContain(
			"error-notification",
		);
	});
});
