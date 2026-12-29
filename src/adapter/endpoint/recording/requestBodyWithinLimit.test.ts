import { describe, expect, it } from "vitest";
import { readRequestBodyWithinLimit } from "./requestBodyWithinLimit";

const halfDuplex = { duplex: "half" } as const;

const chunkedStream = (chunks: Uint8Array[], onCancel: () => void) => {
	let index = 0;
	return new ReadableStream<Uint8Array>({
		pull(controller) {
			const chunk = chunks[index];
			index += 1;
			if (chunk === undefined) controller.close();
			else controller.enqueue(chunk);
		},
		cancel() {
			onCancel();
		},
	});
};

describe("readRequestBodyWithinLimit", () => {
	it.each([
		{
			name: "returns the bytes of a body at the limit",
			request: () =>
				new Request("https://example.test/upload", {
					method: "PUT",
					body: new Uint8Array([1, 2, 3, 4]),
				}),
			expected: new Uint8Array([1, 2, 3, 4]),
		},
		{
			name: "returns an empty array for a request without a body",
			request: () =>
				new Request("https://example.test/upload", { method: "PUT" }),
			expected: new Uint8Array([]),
		},
	])("$name", async ({ request, expected }) => {
		expect(await readRequestBodyWithinLimit(request(), 4)).toEqual(expected);
	});

	it("returns null without reading the body when the declared length is over the limit", async () => {
		const request = new Request("https://example.test/upload", {
			method: "PUT",
			headers: { "content-length": "5" },
			body: new Uint8Array([1, 2, 3, 4, 5]),
		});
		expect(await readRequestBodyWithinLimit(request, 4)).toBeNull();
		expect(request.bodyUsed).toBe(false);
	});

	it("returns null and cancels the stream when a body without a declared length grows past the limit", async () => {
		let cancelled = false;
		const request = new Request("https://example.test/upload", {
			method: "PUT",
			body: chunkedStream(
				[
					new Uint8Array([1, 2, 3]),
					new Uint8Array([4, 5, 6]),
					new Uint8Array([7]),
				],
				() => {
					cancelled = true;
				},
			),
			...halfDuplex,
		});
		expect(request.headers.get("content-length")).toBeNull();
		expect(await readRequestBodyWithinLimit(request, 5)).toBeNull();
		expect(cancelled).toBe(true);
	});
});
