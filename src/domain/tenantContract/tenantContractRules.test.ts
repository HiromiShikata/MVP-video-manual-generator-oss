import { describe, expect, it } from "vitest";
import type { TenantContract } from "./TenantContract";
import {
	isTenantContractPeriodEnded,
	isTenantDeletionDue,
	isTenantRestrictedToExport,
} from "./tenantContractRules";

const contract = (
	status: TenantContract["status"],
	endedAt: string | null = null,
	paidPeriodEnd: string | null = null,
): TenantContract => ({
	tenantId: "tenant-1",
	status,
	paidPeriodEnd,
	endedAt,
	updatedAt: "2026-01-01T00:00:00Z",
});

describe("tenant contract rules", () => {
	it.each([
		["beforePayment", false],
		["active", false],
		["cancellationRequested", false],
		["suspendedForPayment", true],
		["ended", true],
		[null, false],
	] as const)("restricts export for %s as %s", (status, expected) => {
		expect(
			isTenantRestrictedToExport(status === null ? null : contract(status)),
		).toBe(expected);
	});

	it.each([
		["no contract", null, false],
		["not ended", contract("active", "2026-09-01T00:00:00Z"), false],
		[
			"suspended without endedAt, so the suspension date is never used",
			contract("suspendedForPayment", null),
			false,
		],
		["ended without endedAt", contract("ended"), false],
		["exactly 90 days", contract("ended", "2026-09-23T00:00:00.000Z"), false],
		[
			"90 days and one millisecond",
			contract("ended", "2026-09-22T23:59:59.999Z"),
			true,
		],
		["89 days", contract("ended", "2026-09-24T00:00:00.000Z"), false],
		["far in the past", contract("ended", "2020-01-01T00:00:00Z"), true],
	] as const)("deletion due: %s", (_, value, expected) => {
		expect(isTenantDeletionDue(value, "2026-12-22T00:00:00.000Z")).toBe(
			expected,
		);
	});

	it.each([
		["no contract", null, false],
		[
			"cancellation requested, period not yet over",
			contract("cancellationRequested", null, "2026-12-31T00:00:00.000Z"),
			false,
		],
		[
			"cancellation requested, period ended exactly now",
			contract("cancellationRequested", null, "2026-12-22T00:00:00.000Z"),
			true,
		],
		[
			"cancellation requested, period ended earlier",
			contract("cancellationRequested", null, "2026-12-01T00:00:00.000Z"),
			true,
		],
		[
			"cancellation requested without a paid period end",
			contract("cancellationRequested", null, null),
			false,
		],
		[
			"active with a passed period end is not ended by this rule",
			contract("active", null, "2026-12-01T00:00:00.000Z"),
			false,
		],
	] as const)("period end: %s", (_, value, expected) => {
		expect(
			value === null
				? false
				: isTenantContractPeriodEnded(value, "2026-12-22T00:00:00.000Z"),
		).toBe(expected);
	});
});
