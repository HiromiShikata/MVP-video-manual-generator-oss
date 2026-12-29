import { describe, expect, it } from "vitest";
import { auditLogRouteOf } from "./auditLogRouteOf";

describe("auditLogRouteOf", () => {
	it.each([
		[
			"post recording stop",
			"post",
			"/api/recordings/abc/stop",
			{
				operation: "POST /api/recordings/:id/stop",
				targetKind: "recordings",
				targetId: "abc",
			},
		],
		[
			"post user",
			"POST",
			"/api/users/u1",
			{ operation: "POST /api/users/:id", targetKind: "users", targetId: "u1" },
		],
		[
			"sessions collection",
			"POST",
			"/api/sessions",
			{
				operation: "POST /api/sessions",
				targetKind: "sessions",
				targetId: null,
			},
		],
		[
			"missing resource",
			"get",
			"/",
			{ operation: "GET /", targetKind: null, targetId: null },
		],
	])("normalizes %s", (_label, method, pathname, expected) =>
		expect(auditLogRouteOf(method, pathname)).toEqual(expected),
	);
});
