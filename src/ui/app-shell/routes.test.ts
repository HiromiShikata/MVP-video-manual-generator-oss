import { describe, expect, it } from "vitest";

import {
	adminRouteCodes,
	primaryRouteCodes,
	type RouteCode,
	routeCodeOfPathname,
	routeCodes,
	routeLabels,
	routeOfPathname,
	routePathOf,
} from "./routes";

describe("route codes", () => {
	it.each<{ pathname: string; expected: RouteCode }>([
		{ pathname: "/requests", expected: "requests" },
		{ pathname: "/recordings", expected: "recordings" },
		{ pathname: "/works", expected: "works" },
		{ pathname: "/manuals", expected: "manuals" },
		{ pathname: "/users", expected: "users" },
		{ pathname: "/organizations", expected: "organizations" },
		{ pathname: "/positions", expected: "positions" },
		{ pathname: "/roles", expected: "roles" },
		{ pathname: "/", expected: "requests" },
		{ pathname: "/no-such-screen", expected: "requests" },
		{ pathname: "/users/", expected: "requests" },
		{ pathname: "/Users", expected: "requests" },
	])("maps $pathname to $expected", ({ pathname, expected }) => {
		expect(routeCodeOfPathname(pathname)).toBe(expected);
	});

	it.each<{ code: RouteCode; path: string; label: string }>([
		{ code: "requests", path: "/requests", label: "依頼" },
		{ code: "recordings", path: "/recordings", label: "録画" },
		{ code: "works", path: "/works", label: "業務" },
		{ code: "manuals", path: "/manuals", label: "マニュアル" },
		{ code: "users", path: "/users", label: "ユーザー" },
		{ code: "organizations", path: "/organizations", label: "組織" },
		{ code: "positions", path: "/positions", label: "役職" },
		{ code: "roles", path: "/roles", label: "ロール" },
	])(
		"gives $code the path $path and the label $label",
		({ code, path, label }) => {
			expect(routePathOf(code)).toBe(path);
			expect(routeLabels[code]).toBe(label);
			expect(routeCodeOfPathname(routePathOf(code))).toBe(code);
		},
	);

	it.each<{
		pathname: string;
		expected: { code: RouteCode; detailId: string | null };
	}>([
		{
			pathname: "/manuals/abc",
			expected: { code: "manuals", detailId: "abc" },
		},
		{ pathname: "/requests/x", expected: { code: "requests", detailId: "x" } },
		{
			pathname: routePathOf("manuals", "slash/space %?"),
			expected: { code: "manuals", detailId: "slash/space %?" },
		},
		{ pathname: "/manuals/", expected: { code: "requests", detailId: null } },
		{ pathname: "/users/", expected: { code: "requests", detailId: null } },
		{
			pathname: "/manuals/a/b",
			expected: { code: "requests", detailId: null },
		},
		{ pathname: "/no-such/x", expected: { code: "requests", detailId: null } },
		{
			pathname: "/manuals/%E0%A4%A",
			expected: { code: "requests", detailId: null },
		},
	])("maps $pathname to an app route", ({ pathname, expected }) => {
		expect(routeOfPathname(pathname)).toEqual(expected);
	});

	it.each<{
		code: RouteCode;
		detailId: string | null | undefined;
		expected: string;
	}>([
		{ code: "manuals", detailId: "abc", expected: "/manuals/abc" },
		{ code: "requests", detailId: "x", expected: "/requests/x" },
		{
			code: "manuals",
			detailId: "slash/space %?",
			expected: "/manuals/slash%2Fspace%20%25%3F",
		},
		{ code: "manuals", detailId: null, expected: "/manuals" },
		{ code: "manuals", detailId: undefined, expected: "/manuals" },
	])("builds $code detail path $expected", ({ code, detailId, expected }) => {
		expect(routePathOf(code, detailId)).toBe(expected);
		expect(routeOfPathname(expected)).toEqual({
			code,
			detailId: detailId ?? null,
		});
	});
});

describe("skill map routes", () => {
	it("parses the skill list, a skill detail, and a user's skills", () => {
		expect(routeOfPathname("/skills")).toEqual({
			code: "skills",
			detailId: null,
		});
		expect(routeOfPathname("/skills/skill-1")).toEqual({
			code: "skills",
			detailId: "skill-1",
		});
		expect(routeOfPathname("/users/user-1/skills")).toEqual({
			code: "userSkills",
			detailId: "user-1",
		});
	});

	it("builds the user's skills path from the user id", () => {
		expect(routePathOf("userSkills", "user 1")).toBe("/users/user%201/skills");
		expect(routeLabels.skills).toBe("スキルマップ");
		expect(routeLabels.userSkills).toBe("自分のスキル");
	});
});

describe("settings route", () => {
	it("is registered outside the primary and admin route groups", () => {
		expect(routeCodes).toContain("settings");
		expect(primaryRouteCodes).not.toContain("settings");
		expect(adminRouteCodes).not.toContain("settings");
	});
});

describe("work notes route", () => {
	it.each([
		{ pathname: "/work-notes", code: "workNotes", detailId: null },
		{ pathname: "/work-notes/new", code: "workNotes", detailId: "new" },
	])(
		"maps $pathname to the work notes route",
		({ pathname, code, detailId }) => {
			expect(routeOfPathname(pathname)).toEqual({ code, detailId });
		},
	);

	it.each([
		{ code: "workNotes" as const, detailId: null, path: "/work-notes" },
		{ code: "workNotes" as const, detailId: "new", path: "/work-notes/new" },
	])("builds $path from the route", ({ code, detailId, path }) => {
		expect(routePathOf(code, detailId)).toBe(path);
	});
});

describe("manual draft route", () => {
	it("reads and writes the draft id in the path", () => {
		expect(routeOfPathname("/manual-drafts/draft-sample")).toEqual({
			code: "manualDrafts",
			detailId: "draft-sample",
		});
		expect(routePathOf("manualDrafts", "draft-sample")).toBe(
			"/manual-drafts/draft-sample",
		);
	});
});

describe("inquiries route", () => {
	it.each([
		{ pathname: "/inquiries", code: "inquiries", detailId: null },
		{
			pathname: "/inquiries/inquiry-sample-1",
			code: "inquiries",
			detailId: "inquiry-sample-1",
		},
	])(
		"maps $pathname to the inquiries route",
		({ pathname, code, detailId }) => {
			expect(routeOfPathname(pathname)).toEqual({ code, detailId });
		},
	);

	it.each([
		{ code: "inquiries" as const, detailId: null, path: "/inquiries" },
		{
			code: "inquiries" as const,
			detailId: "inquiry-sample-1",
			path: "/inquiries/inquiry-sample-1",
		},
	])("builds $path from the route", ({ code, detailId, path }) => {
		expect(routePathOf(code, detailId)).toBe(path);
	});
});
