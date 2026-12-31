import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../currentUser";
import { sessionExpiredEventName } from "./apiFetch";
import { useCurrentUser } from "./useCurrentUser";

const signedInUser: CurrentUser = {
	userId: "user-1",
	tenantId: "tenant-1",
	displayName: "Worker",
	tenantName: "Tenant",
	organizationNames: [],
	positionNames: [],
	roleKind: "tenantDefined",
	permissionCodes: [],
};

describe("useCurrentUser", () => {
	it("returns to the signed-out state when the session expires", () => {
		const { result } = renderHook(() => useCurrentUser(signedInUser));
		expect(result.current.user).toEqual(signedInUser);
		act(() => {
			window.dispatchEvent(new Event(sessionExpiredEventName));
		});
		expect(result.current.user).toBeNull();
	});
});
