import { describe, expect, it } from "vitest";
import type { UserRow } from "./UsersPage";
import { toUserRows } from "./toUserRows";

type UserResponseItem = {
	userId: string;
	displayName: string;
	loginEmail: string;
	accountStatus: "active" | "stopped";
	roleIds: string[];
	userOrganizationPositions: {
		organizationId: string;
		positionId: string;
	}[];
};

type ToUserRowsInput = {
	users: UserResponseItem[];
	organizations: {
		organizationId: string;
		organizationName: string;
	}[];
	positions: {
		positionId: string;
		positionName: string;
		positionRank: number;
	}[];
	roles: { roleId: string; roleName: string }[];
	todayUsageCounts: { userId: string; countedOperationCount: number }[];
};

type UserRowCase = {
	name: string;
	input: ToUserRowsInput;
	expected: UserRow;
};

const cases: UserRowCase[] = [
	{
		name: "maps an active account email and status",
		input: {
			users: [
				{
					userId: "user-admin",
					displayName: "管理者",
					loginEmail: "admin@example.test",
					accountStatus: "active",
					roleIds: [],
					userOrganizationPositions: [],
				},
			],
			organizations: [],
			positions: [],
			roles: [],
			todayUsageCounts: [],
		},
		expected: {
			displayName: "管理者",
			loginEmail: "admin@example.test",
			organizationNames: [],
			positionNames: [],
			roleName: "",
			todayUsageCount: 0,
			accountStatus: "active",
		},
	},
	{
		name: "maps a stopped account status",
		input: {
			users: [
				{
					userId: "user-stopped",
					displayName: "停止ユーザー",
					loginEmail: "stopped@example.test",
					accountStatus: "stopped",
					roleIds: [],
					userOrganizationPositions: [],
				},
			],
			organizations: [],
			positions: [],
			roles: [],
			todayUsageCounts: [],
		},
		expected: {
			displayName: "停止ユーザー",
			loginEmail: "stopped@example.test",
			organizationNames: [],
			positionNames: [],
			roleName: "",
			todayUsageCount: 0,
			accountStatus: "stopped",
		},
	},
	{
		name: "maps organization and position names instead of the rank",
		input: {
			users: [
				{
					userId: "user-position",
					displayName: "役職ユーザー",
					loginEmail: "position@example.test",
					accountStatus: "active",
					roleIds: [],
					userOrganizationPositions: [
						{
							organizationId: "organization-test",
							positionId: "position-test",
						},
					],
				},
			],
			organizations: [
				{
					organizationId: "organization-test",
					organizationName: "テスト組織",
				},
			],
			positions: [
				{
					positionId: "position-test",
					positionName: "テスト役職",
					positionRank: 1,
				},
			],
			roles: [],
			todayUsageCounts: [{ userId: "user-position", countedOperationCount: 4 }],
		},
		expected: {
			displayName: "役職ユーザー",
			loginEmail: "position@example.test",
			organizationNames: ["テスト組織"],
			positionNames: ["テスト役職"],
			roleName: "",
			todayUsageCount: 4,
			accountStatus: "active",
		},
	},
	{
		name: "maps the first role name",
		input: {
			users: [
				{
					userId: "user-owner",
					displayName: "オーナー",
					loginEmail: "owner@example.test",
					accountStatus: "active",
					roleIds: ["role-owner", "role-member"],
					userOrganizationPositions: [],
				},
			],
			organizations: [],
			positions: [],
			roles: [
				{ roleId: "role-owner", roleName: "Owner" },
				{ roleId: "role-member", roleName: "Member" },
			],
			todayUsageCounts: [],
		},
		expected: {
			displayName: "オーナー",
			loginEmail: "owner@example.test",
			organizationNames: [],
			positionNames: [],
			roleName: "Owner",
			todayUsageCount: 0,
			accountStatus: "active",
		},
	},
	{
		name: "uses zero when there is no role or usage count",
		input: {
			users: [
				{
					userId: "user-no-usage",
					displayName: "利用なし",
					loginEmail: "none@example.test",
					accountStatus: "active",
					roleIds: [],
					userOrganizationPositions: [],
				},
			],
			organizations: [],
			positions: [],
			roles: [],
			todayUsageCounts: [{ userId: "another-user", countedOperationCount: 9 }],
		},
		expected: {
			displayName: "利用なし",
			loginEmail: "none@example.test",
			organizationNames: [],
			positionNames: [],
			roleName: "",
			todayUsageCount: 0,
			accountStatus: "active",
		},
	},
];

describe("toUserRows", () => {
	it.each(cases)("$name", ({ input, expected }) => {
		expect(toUserRows(input)).toEqual([expected]);
	});
});
