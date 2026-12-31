import { vi } from "vitest";
import type { Position } from "../../domain/position/Position";
import type { Recording } from "../../domain/recording/Recording";
import type { Role } from "../../domain/role/Role";
import type { TenantId, UserId, WorkNoteId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { RecordingRepository } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import type { UserRegisteredWork } from "../../domain/work/UserRegisteredWork";
import type { WorkNote } from "../../domain/work/WorkNote";
import type {
	WorkListRepository,
	WorkListSnapshot,
} from "../workList/workListPorts";
import type {
	UserRegisteredWorkWriter,
	WorkNoteTranscriber,
} from "./workNotePorts";
import type { WorkNoteUseCaseDependencies } from "./workNoteUseCases";

export const tenantId = "tenant-1" as TenantId;
export const otherTenantId = "tenant-2" as TenantId;
export const fixedNow = "2026-12-31T01:00:00.000Z" as UtcIso8601;

export const shareKnowledgeRole: Role = {
	roleId: "role-share",
	roleKind: "tenantDefined",
	tenantId,
	roleName: "share",
	permissionCodes: ["shareKnowledge"],
};

export const makeUser = (
	userId: string,
	options: {
		tenant?: TenantId;
		organizationIds?: string[];
		roleIds?: string[];
		accountStatus?: User["accountStatus"];
	} = {},
): User => {
	const organizationIds = options.organizationIds ?? [];
	return {
		userId: userId as UserId,
		tenantId: options.tenant ?? tenantId,
		displayName: `name-${userId}`,
		loginEmail: `${userId}@example.com`,
		roleIds: options.roleIds ?? [],
		userOrganizationPositions: organizationIds.map((organizationId) => ({
			userId,
			organizationId,
			positionId: "position-1",
		})),
		userOrganizations: organizationIds.map((organizationId) => ({
			userId,
			organizationId,
		})),
		accountStatus: options.accountStatus ?? "active",
	};
};

export const positions: Position[] = [
	{ positionId: "position-1", tenantId, positionRank: 1 },
];

export const note = (
	workNoteId: string,
	workId: string,
	author: User,
	noteText = "step note",
): WorkNote => ({
	workNoteId: workNoteId as WorkNoteId,
	workId,
	tenantId: author.tenantId,
	authorUserId: author.userId,
	inputKind: "text",
	noteText,
	createdAt: fixedNow,
});

export type FakeStores = {
	workNotes: WorkNote[];
	registeredWorks: UserRegisteredWork[];
	savedRegisteredWorks: Array<{
		work: UserRegisteredWork;
		registeredAt: UtcIso8601;
	}>;
	users: User[];
	roles: Role[];
	snapshot: WorkListSnapshot | null;
	recordings: Recording[];
};

export const makeStores = (
	overrides: Partial<FakeStores> = {},
): FakeStores => ({
	workNotes: [],
	registeredWorks: [],
	savedRegisteredWorks: [],
	users: [],
	roles: [shareKnowledgeRole],
	snapshot: null,
	recordings: [],
	...overrides,
});

export const makeDependencies = (
	stores: FakeStores,
	options: { ids?: string[] } = {},
) => {
	const ids = [...(options.ids ?? [])];
	const newId = () =>
		ids.shift() ?? `generated-${stores.workNotes.length}-${Math.random()}`;
	const workNoteRepository = {
		listWorkNotesByTenant: vi.fn(
			async ({ tenantId: tenant }: { tenantId: TenantId }) =>
				stores.workNotes.filter((item) => item.tenantId === tenant),
		),
		listWorkNotesByWork: vi.fn(
			async ({
				tenantId: tenant,
				workId,
			}: {
				tenantId: TenantId;
				workId: string;
			}) =>
				stores.workNotes.filter(
					(item) => item.tenantId === tenant && item.workId === workId,
				),
		),
		findWorkNoteById: vi.fn(async () => null),
		saveWorkNote: vi.fn(
			async ({ workNote }: { tenantId: TenantId; workNote: WorkNote }) => {
				stores.workNotes.push(workNote);
			},
		),
	};
	const userRegisteredWorkRepository = {
		listUserRegisteredWorksByTenant: vi.fn(
			async ({ tenantId: tenant }: { tenantId: TenantId }) =>
				stores.registeredWorks.filter((item) => item.tenantId === tenant),
		),
		findUserRegisteredWorkById: vi.fn(async () => null),
	};
	const userRegisteredWorkWriter: UserRegisteredWorkWriter = {
		saveUserRegisteredWork: vi.fn(async (input) => {
			stores.savedRegisteredWorks.push(input);
			stores.registeredWorks.push(input.work);
		}),
	};
	const workListRepository: WorkListRepository = {
		readLatestWorkAnalysis: vi.fn(async () => stores.snapshot),
		listManualStatusesByWorkName: vi.fn(async () => []),
	};
	const recordingRepository = {
		listAllRecordings: vi.fn(async () => stores.recordings),
		listRecordingsByRecorderUserIds: vi.fn(async () => stores.recordings),
	} as unknown as RecordingRepository;
	const userDirectory = {
		findUserById: vi.fn(
			async (userId: UserId) =>
				stores.users.find((item) => item.userId === userId) ?? null,
		),
		listUsersByTenantId: vi.fn(async (tenant: TenantId) =>
			stores.users.filter((item) => item.tenantId === tenant),
		),
		listPositionsByTenantId: vi.fn(async () => positions),
		listRolesByTenantId: vi.fn(async (tenant: TenantId) =>
			stores.roles.filter((role) => role.tenantId === tenant),
		),
		listSuperUserRoles: vi.fn(async () => []),
	};
	const dependencies: WorkNoteUseCaseDependencies = {
		workNoteRepository,
		userRegisteredWorkRepository,
		userRegisteredWorkWriter,
		workListRepository,
		recordingRepository,
		userDirectory,
		newId,
		now: () => fixedNow,
	};
	return {
		dependencies,
		workNoteRepository,
		userRegisteredWorkWriter,
		userDirectory,
	};
};

export const makeTranscriber = (
	text = "transcribed text",
): WorkNoteTranscriber & {
	transcribeWorkNoteAudio: ReturnType<typeof vi.fn>;
} => ({
	transcribeWorkNoteAudio: vi.fn(async () => text),
});
