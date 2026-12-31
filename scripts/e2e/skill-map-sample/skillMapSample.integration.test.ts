import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { D1SkillDatabase } from "../../../src/adapter/d1/D1SkillDatabase";
import { hashPassword } from "../../../src/domain/account/hashPassword";
import type { User } from "../../../src/domain/user/User";
import worker from "../../../src/worker/index";
import {
	buildSkillMapSampleSqlChunks,
	type Cell,
	people,
	recordingMinutes,
	sampleLoginPassword,
	sampleRoleIds,
	sampleSupervisorKey,
	sampleTenantId,
	skillId,
	skills,
	supervisor,
	userId,
} from "./sampleCompany";

type Proxy = PlatformProxy<{ DB: D1SkillDatabase }>;
let proxy: Proxy;
// One D1 batch per SQL text: the seed is hundreds of statements, and a round trip per statement
// exceeds the hook timeout on a loaded host.
const runSql = async (sql: string) => {
	const statements = sql
		.split(";")
		.map((part) => part.trim())
		.filter((part) => part.length > 0)
		.map((statement) => proxy.env.DB.prepare(statement));
	await proxy.env.DB.batch(statements);
};
const persistDirectory = mkdtempSync(join(tmpdir(), "skill-map-sample-"));
const migrationDirectory = join(process.cwd(), "migrations");

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1SkillDatabase }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	for (const migrationFile of readdirSync(migrationDirectory)
		.filter((fileName) => fileName.endsWith(".sql"))
		.sort())
		await runSql(readFileSync(join(migrationDirectory, migrationFile), "utf8"));
	const passwordHash = await hashPassword(sampleLoginPassword);
	// Each chunk is one multi-statement exec, so the seed costs a handful of round trips.
	for (const chunk of buildSkillMapSampleSqlChunks(passwordHash))
		await runSql(chunk);
});

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

const supervisorViewer = {
	userId: userId(sampleSupervisorKey),
	tenantId: sampleTenantId,
	displayName: supervisor.name,
	loginEmail: `${sampleSupervisorKey}@example.invalid`,
	roleIds: [sampleRoleIds.admin, sampleRoleIds.crossOrganization],
	userOrganizationPositions: [
		{
			userId: userId(sampleSupervisorKey),
			organizationId: "org-sample-soumu",
			positionId: "pos-sample-kacho",
		},
	],
	userOrganizations: [
		{ userId: userId(sampleSupervisorKey), organizationId: "org-sample-soumu" },
	],
	accountStatus: "active",
} as unknown as User;

const fetchWithViewer = (path: string) =>
	worker.fetch(new Request(`https://example.test${path}`), {
		DB: proxy.env.DB,
		FEATURE_FLAGS: "skill-map",
		viewerResolver: async () => supervisorViewer,
	} as never);

// Expectations are the spec rule (docs: 習熟度の段階) applied to the raw sample rows. Nothing here is
// stored: the server computes its own values from the same rows and must agree with these.
const median = (values: number[]): number | null => {
	if (values.length === 0) return null;
	const sorted = [...values].sort((first, second) => first - second);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1
		? sorted[middle]
		: (sorted[middle - 1] + sorted[middle]) / 2;
};

const durationsSeconds = (cell: Cell | undefined): number[] =>
	cell?.n && cell.m !== undefined
		? recordingMinutes(cell.n, cell.m).map((minutes) => minutes * 60)
		: [];

const referenceSecondsOf = (
	skillIndex: number,
	baseMinutes: number,
): number | null => {
	const sharerDurations = people.flatMap((person) =>
		person.cells[skillIndex]?.shared
			? durationsSeconds(person.cells[skillIndex])
			: [],
	);
	if (sharerDurations.length < 3) return null;
	const reference = median(sharerDurations);
	// The sample is built so that the sharers' median is the design's base; a mismatch is a sample bug.
	expect(reference).toBe(baseMinutes * 60);
	return reference;
};

const expectedOf = (
	cell: Cell | undefined,
	reference: number | null,
	hasManual: boolean,
) => {
	const occurrenceCount = cell?.n ?? 0;
	const medianSeconds = median(durationsSeconds(cell));
	const hasReadCurrentManual = hasManual && Boolean(cell?.read);
	const hasSharedManual = Boolean(cell?.shared);
	const required = occurrenceCount >= 3;
	const candidate =
		required && hasSharedManual
			? 4
			: required &&
					medianSeconds !== null &&
					reference !== null &&
					medianSeconds <= reference * 2
				? 3
				: occurrenceCount >= 1
					? 2
					: hasReadCurrentManual
						? 1
						: null;
	return {
		confirmedLevel: cell?.c ?? null,
		candidateLevel: candidate,
		occurrenceCount,
		medianDurationSeconds: medianSeconds,
	};
};

const everyoneWithCells: {
	userId: string;
	organizationKey: "soumu" | "keiri";
	cells: (Cell | undefined)[];
}[] = [
	{ userId: userId(supervisor.key), organizationKey: "soumu", cells: [] },
	...people.map((person) => ({
		userId: userId(person.key),
		organizationKey: person.organizationKey,
		cells: person.cells,
	})),
];

const organizations = [
	{ organizationId: "org-sample-soumu", organizationKey: "soumu" as const },
	{ organizationId: "org-sample-keiri", organizationKey: "keiri" as const },
];

describe("skill map sample company on a fresh local D1", () => {
	// One list per organization filter, so every request stays inside the per-test timeout.
	it.each(organizations)(
		"lists the people of $organizationKey with their confirmed and candidate levels",
		async ({ organizationId, organizationKey }) => {
			const response = await fetchWithViewer(
				`/api/skills?organizationId=${organizationId}`,
			);
			expect(response.status).toBe(200);
			const body = (await response.json()) as {
				skills: {
					skillId: string;
					skillName: string;
					independentPersonCount: number;
				}[];
				people: {
					userId: string;
					levels: {
						skillId: string;
						confirmedLevel: number | null;
						candidateLevel: number | null;
						occurrenceCount: number;
						medianDurationSeconds: number | null;
					}[];
				}[];
				canManageProficiency: boolean;
				organizations: { organizationId: string; organizationName: string }[];
			};
			// The contract does not fix the order of the skills, so the names are compared sorted.
			expect(body.skills.map((skill) => skill.skillName).sort()).toEqual(
				skills.map((skill) => skill.name).sort(),
			);
			expect(body.canManageProficiency).toBe(true);
			expect(body.organizations.map((item) => item.organizationName)).toEqual([
				"総務部",
				"経理部",
			]);
			const members = everyoneWithCells.filter(
				(entry) => entry.organizationKey === organizationKey,
			);
			expect(body.people.map((person) => person.userId).sort()).toEqual(
				members.map((entry) => entry.userId).sort(),
			);

			skills.forEach((skill, skillIndex) => {
				const reference = referenceSecondsOf(skillIndex, skill.baseMinutes);
				const listed = body.skills.find(
					(item) => item.skillId === skillId(skill.key),
				);
				// The count under a column is over the people this list shows, the organization filter included.
					const independent = members.filter(
					(entry) => (entry.cells[skillIndex]?.c ?? 0) >= 3,
				).length;
				expect(listed?.independentPersonCount, skill.key).toBe(independent);
				for (const entry of members) {
					const person = body.people.find(
						(item) => item.userId === entry.userId,
					);
					const level = person?.levels.find(
						(item) => item.skillId === skillId(skill.key),
					);
					const expected = expectedOf(
						entry.cells[skillIndex],
						reference,
						skill.manual !== null,
					);
					expect(level, `${entry.userId} ${skill.key}`).toEqual({
						skillId: skillId(skill.key),
						...expected,
					});
				}
			});
		},
	);

	it.each(skills.map((skill, skillIndex) => ({ skill, skillIndex })))(
		"returns the detail of $skill.key with the reference duration and the manual",
		async ({ skill, skillIndex }) => {
			const response = await fetchWithViewer(
				`/api/skills/${skillId(skill.key)}`,
			);
			expect(response.status).toBe(200);
			const body = (await response.json()) as {
				referenceDurationSeconds: number | null;
				manual: { manualVersionNumber: number; readPersonCount: number } | null;
				people: {
					userId: string;
					confirmedLevel: number | null;
					candidateLevel: number | null;
					occurrenceCount: number;
					medianDurationSeconds: number | null;
				}[];
			};
			const reference = referenceSecondsOf(skillIndex, skill.baseMinutes);
			expect(body.referenceDurationSeconds).toBe(reference);
			if (skill.manual === null) expect(body.manual).toBeNull();
			else {
				expect(body.manual?.manualVersionNumber).toBe(
					skill.manual.versionCount,
				);
				const readers = everyoneWithCells.filter(
					(entry) => entry.cells[skillIndex]?.read,
				).length;
				expect(body.manual?.readPersonCount).toBe(readers);
			}
			for (const entry of everyoneWithCells) {
				const person = body.people.find((item) => item.userId === entry.userId);
				const { confirmedLevel, ...expected } = expectedOf(
						entry.cells[skillIndex],
						reference,
						skill.manual !== null,
					);
					// The detail carries the confirmed assessment itself; the list carries only its level.
					expect(person, `${entry.userId} ${skill.key}`).toMatchObject({
						...expected,
						confirmed: confirmedLevel === null ? null : { skillLevel: confirmedLevel },
					});
			}
		},
	);

	it("answers 404 for a skill of another company", async () => {
		const response = await worker.fetch(
			new Request(`https://example.test/api/skills/${skillId("invoice")}`),
			{
				DB: proxy.env.DB,
				FEATURE_FLAGS: "skill-map",
				viewerResolver: async () =>
					({
						...supervisorViewer,
						tenantId: "tenant-other",
					}) as unknown as User,
			} as never,
		);
		expect(response.status).toBe(404);
	});
});
