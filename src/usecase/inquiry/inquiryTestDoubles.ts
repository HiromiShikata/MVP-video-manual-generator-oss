import type { Inquiry } from "../../domain/inquiry/Inquiry";
import type { InquiryReplyDraft } from "../../domain/inquiry/InquiryReplyDraft";
import type { InquiryRepository } from "../../domain/inquiry/InquiryRepository";
import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { Position } from "../../domain/position/Position";
import type { PositionRepository } from "../../domain/position/PositionRepository";
import type { Role } from "../../domain/role/Role";
import type { RoleRepository } from "../../domain/role/RoleRepository";
import type {
	InquiryId,
	InquiryReplyDraftId,
	ManualId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UsageCount } from "../../domain/usage/UsageCount";
import type { UsageCountRepository } from "../../domain/usage/UsageCountRepository";
import type { User } from "../../domain/user/User";
import type { UserRepository } from "../../domain/user/UserRepository";
import type {
	ManualDocumentStore,
	ManualRepository,
} from "../manual/manualPorts";
import type {
	InquiryManualNameReader,
	InquiryReplyDraftWriter,
	InquiryReplyDraftWriterOutput,
	InquiryUseCaseDependencies,
} from "./inquiryPorts";

export const tenantId = "tenant-a" as TenantId;
export const otherTenantId = "tenant-b" as TenantId;
export const shareRoleId = "role-share";
export const shareKnowledgeRole: Role = {
	roleId: shareRoleId,
	roleKind: "tenantDefined",
	tenantId,
	roleName: "share",
	permissionCodes: ["shareKnowledge"],
};

export const makeUser = (
	overrides: Partial<Omit<User, "userId">> & { userId: string },
): User => ({
	tenantId,
	displayName: overrides.userId,
	loginEmail: `${overrides.userId}@example.test`,
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
	...overrides,
	userId: overrides.userId as UserId,
});

export class InMemoryInquiryRepository implements InquiryRepository {
	inquiries = new Map<string, Inquiry>();
	drafts = new Map<string, InquiryReplyDraft>();
	async listInquiriesByTenant(input: { tenantId: TenantId }) {
		return [...this.inquiries.values()].filter(
			(inquiry) => inquiry.tenantId === input.tenantId,
		);
	}
	async findInquiryById(input: { tenantId: TenantId; inquiryId: InquiryId }) {
		const inquiry = this.inquiries.get(input.inquiryId);
		return inquiry && inquiry.tenantId === input.tenantId ? inquiry : null;
	}
	async saveInquiry(input: { inquiry: Inquiry }) {
		this.inquiries.set(input.inquiry.inquiryId, input.inquiry);
	}
	async listInquiryReplyDraftsByInquiry(input: {
		tenantId: TenantId;
		inquiryId: InquiryId;
	}) {
		return [...this.drafts.values()].filter(
			(draft) =>
				draft.tenantId === input.tenantId &&
				draft.inquiryId === input.inquiryId,
		);
	}
	async findInquiryReplyDraftById(input: {
		tenantId: TenantId;
		inquiryReplyDraftId: InquiryReplyDraftId;
	}) {
		const draft = this.drafts.get(input.inquiryReplyDraftId);
		return draft && draft.tenantId === input.tenantId ? draft : null;
	}
	async saveInquiryReplyDraft(input: { draft: InquiryReplyDraft }) {
		this.drafts.set(input.draft.inquiryReplyDraftId, input.draft);
	}
}

export class InMemoryUserRepository
	implements Pick<UserRepository, "listUsers">
{
	constructor(public users: User[]) {}
	async listUsers(input: { tenantId: TenantId | null }) {
		return this.users.filter(
			(user) => input.tenantId === null || user.tenantId === input.tenantId,
		);
	}
}

export class InMemoryPositionRepository
	implements Pick<PositionRepository, "listPositions">
{
	constructor(public positions: Position[] = []) {}
	async listPositions(input: { tenantId: TenantId | null }) {
		return this.positions.filter(
			(position) =>
				input.tenantId === null || position.tenantId === input.tenantId,
		);
	}
}

export class InMemoryRoleRepository
	implements Pick<RoleRepository, "listRoles">
{
	constructor(public roles: Role[] = [shareKnowledgeRole]) {}
	async listRoles(input: { tenantId: TenantId | null }) {
		return this.roles.filter(
			(role) =>
				input.tenantId === null ||
				role.tenantId === input.tenantId ||
				role.tenantId === null,
		);
	}
}

export class InMemoryUsageCountRepository implements UsageCountRepository {
	counts = new Map<string, UsageCount>();
	private key(userId: UserId, usageDayJst: string) {
		return `${userId}|${usageDayJst}`;
	}
	async findUsageCount(input: { userId: UserId; usageDayJst: string }) {
		return this.counts.get(this.key(input.userId, input.usageDayJst)) ?? null;
	}
	async saveUsageCount(usageCount: UsageCount) {
		this.counts.set(
			this.key(usageCount.userId, usageCount.usageDayJst),
			usageCount,
		);
	}
	async compareAndSaveUsageCount(input: {
		expectedCountedOperationCount: number | null;
		usageCount: UsageCount;
	}) {
		const stored = this.counts.get(
			this.key(input.usageCount.userId, input.usageCount.usageDayJst),
		);
		if (
			(stored?.countedOperationCount ?? null) !==
			input.expectedCountedOperationCount
		)
			return false;
		await this.saveUsageCount(input.usageCount);
		return true;
	}
}

export class InMemoryManualStore
	implements
		Pick<ManualRepository, "listManualVersionsByTenantId">,
		ManualDocumentStore,
		InquiryManualNameReader
{
	versions: (ManualVersion & { tenantId: TenantId })[] = [];
	documents = new Map<string, ManualDocument>();
	names = new Map<ManualId, string>();
	async listManualVersionsByTenantId(input: { tenantId: TenantId }) {
		return this.versions.filter(
			(version) => version.tenantId === input.tenantId,
		);
	}
	async listManualNamesByTenant(input: { tenantId: TenantId }) {
		return this.versions
			.filter((version) => version.tenantId === input.tenantId)
			.flatMap((version) => {
				const manualName = this.names.get(version.manualId);
				return manualName === undefined
					? []
					: [{ manualId: version.manualId, manualName }];
			});
	}
	async saveManualDocument(input: {
		manualId: ManualId;
		manualVersionNumber: number;
		document: ManualDocument;
	}) {
		this.documents.set(
			`${input.manualId}|${input.manualVersionNumber}`,
			input.document,
		);
	}
	async findManualDocument(input: {
		manualId: ManualId;
		manualVersionNumber: number;
	}) {
		return (
			this.documents.get(`${input.manualId}|${input.manualVersionNumber}`) ??
			null
		);
	}
}

export class ScriptedInquiryReplyDraftWriter
	implements InquiryReplyDraftWriter
{
	calls = 0;
	constructor(public output: InquiryReplyDraftWriterOutput) {}
	async writeInquiryReplyDraft() {
		this.calls += 1;
		return this.output;
	}
}

export const makeDependencies = (overrides: {
	inquiryRepository?: InMemoryInquiryRepository;
	users?: User[];
	positions?: Position[];
	roles?: Role[];
	manualStore?: InMemoryManualStore;
	usageCountRepository?: InMemoryUsageCountRepository;
	writer?: InquiryReplyDraftWriter;
	ids?: string[];
}) => {
	const inquiryRepository =
		overrides.inquiryRepository ?? new InMemoryInquiryRepository();
	const manualStore = overrides.manualStore ?? new InMemoryManualStore();
	const ids = [...(overrides.ids ?? [])];
	const usageCountRepository =
		overrides.usageCountRepository ?? new InMemoryUsageCountRepository();
	const writer =
		overrides.writer ??
		new ScriptedInquiryReplyDraftWriter({ hasEvidence: false });
	const dependencies: InquiryUseCaseDependencies = {
		inquiryRepository,
		userRepository: new InMemoryUserRepository(overrides.users ?? []),
		positionRepository: new InMemoryPositionRepository(overrides.positions),
		roleRepository: new InMemoryRoleRepository(overrides.roles),
		manualRepository: manualStore,
		manualDocumentStore: manualStore,
		manualNameReader: manualStore,
		usageCountRepository,
		inquiryReplyDraftWriter: writer,
		newId: () => ids.shift() ?? `id-${Math.random().toString(36).slice(2)}`,
		now: () => "2026-12-31T01:00:00.000Z",
	};
	return {
		dependencies,
		inquiryRepository,
		manualStore,
		usageCountRepository,
		writer,
	};
};
