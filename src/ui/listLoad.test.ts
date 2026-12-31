import { describe, expect, it } from "vitest";
import { ApiRequestError } from "./app/apiFetch";
import { requireOkResponse } from "./listLoad";

describe("requireOkResponse", () => {
	it.each([
		{ status: 200, throws: false },
		{ status: 404, throws: true },
		{ status: 500, throws: true },
	])("status $status throws $throws", ({ status, throws }) => {
		const response = new Response(null, { status });
		const check = () => requireOkResponse(response);
		if (throws) expect(check).toThrow(ApiRequestError);
		else expect(check()).toBe(response);
	});
});
