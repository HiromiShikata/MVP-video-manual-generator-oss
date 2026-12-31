import { describe, expect, it } from "vitest";
import { BULK_UPLOAD_FEATURE_FLAG } from "../featureFlags";
import worker from "./index";

const paths = [
	"/api/users/import",
	"/api/organizations/import",
	"/api/positions/import",
];
describe("bulk upload feature gate", () => {
	it('exports the "bulk-upload" flag name', () =>
		expect(BULK_UPLOAD_FEATURE_FLAG).toBe("bulk-upload"));
	it.each(paths)(
		"returns 404 before session handling when the flag is off: %s",
		async (path) => {
			const response = await worker.fetch(
				new Request(`https://example.test${path}`, {
					method: "POST",
					body: "not-json",
				}),
				{ FEATURE_FLAGS: "e2e-base" },
			);
			expect(response.status).toBe(404);
			expect(await response.json()).toEqual({ error: "notFound" });
		},
	);
	it.each(paths)(
		"reaches the handler when the flag is on: %s",
		async (path) => {
			const response = await worker.fetch(
				new Request(`https://example.test${path}`, {
					method: "POST",
					body: "not-json",
				}),
				{ FEATURE_FLAGS: "bulk-upload" },
			);
			expect(response.status).not.toBe(404);
		},
	);
});
