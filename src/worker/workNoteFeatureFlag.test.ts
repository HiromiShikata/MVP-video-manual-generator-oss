import { describe, expect, it } from "vitest";
import { fakeD1Database } from "../adapter/d1/fakeD1Database";
import worker from "./index";

const requests = [
	new Request("http://localhost/api/work-note-works"),
	new Request("http://localhost/api/work-notes?workId=w"),
	new Request("http://localhost/api/work-notes", {
		method: "POST",
		body: "{}",
	}),
	new Request("http://localhost/api/work-note-transcriptions", {
		method: "POST",
		headers: { "content-type": "audio/webm" },
		body: new Uint8Array([1]),
	}),
	new Request("http://localhost/api/manual-drafts/draft-1/publish", {
		method: "POST",
	}),
];

const environment = (featureFlags: string) =>
	({
		DB: fakeD1Database(),
		FEATURE_FLAGS: featureFlags,
		viewerResolver: async () => null,
	}) as unknown as Parameters<typeof worker.fetch>[1];

describe("work-note API behind the work-note feature flag", () => {
	it.each(requests.map((_request, index) => [index]))(
		"returns 404 for request %i when the flag is off",
		async (index) => {
			const request = requests[index];
			if (request === undefined) throw new Error(`no request at ${index}`);
			const response = await worker.fetch(
				request.clone(),
				environment("manual,work-list"),
			);
			expect(response.status).toBe(404);
		},
	);

	it("reaches the work-note API when the flag is on", async () => {
		const response = await worker.fetch(
			new Request("http://localhost/api/work-note-works"),
			environment("manual,work-note"),
		);
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "unauthenticated" });
	});
});
