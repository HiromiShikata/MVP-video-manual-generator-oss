import { describe, expect, it } from "vitest";
import type { TenantId } from "../shared/ids";
import type { Position } from "./Position";
import { canOutrankPosition } from "./Position";

const position = (tenantId: string, positionRank: number) =>
	({ tenantId: tenantId as TenantId, positionRank }) as Position;

describe("position outranking", () => {
	it.each([
		{
			senior: position("tenant-1", 3),
			junior: position("tenant-1", 2),
			expected: true,
		},
		{
			senior: position("tenant-1", 2),
			junior: position("tenant-1", 2),
			expected: false,
		},
		{
			senior: position("tenant-1", 1),
			junior: position("tenant-1", 2),
			expected: false,
		},
		{
			senior: position("tenant-1", 3),
			junior: position("tenant-2", 2),
			expected: false,
		},
	])(
		"returns $expected for the position ranks and tenants",
		({ senior, junior, expected }) => {
			expect(canOutrankPosition(senior, junior)).toBe(expected);
		},
	);
});
