import { describe, expect, it } from "vitest";
import { ApiRequestError } from "./app/apiFetch";
import { requireOkResponseWhen } from "./listLoad";

describe("requireOkResponseWhen", () => {
	it.each([
		{ enabled: true, status: 200, throws: false },
		{ enabled: true, status: 404, throws: true },
		{ enabled: true, status: 500, throws: true },
		{ enabled: false, status: 500, throws: false },
	])(
		"enabled $enabled with status $status throws $throws",
		({ enabled, status, throws }) => {
			const response = new Response(null, { status });
			const check = () => requireOkResponseWhen(enabled)(response);
			if (throws) expect(check).toThrow(ApiRequestError);
			else expect(check()).toBe(response);
		},
	);
});
