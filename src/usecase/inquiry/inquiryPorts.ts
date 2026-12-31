import type { InquiryRepository } from "../../domain/inquiry/InquiryRepository";
import type { Position } from "../../domain/position/Position";
import type { PositionRepository } from "../../domain/position/PositionRepository";
import type { Role } from "../../domain/role/Role";
import type { RoleRepository } from "../../domain/role/RoleRepository";
import type { ManualId, TenantId, UserId } from "../../domain/shared/ids";
import type { UsageCountRepository } from "../../domain/usage/UsageCountRepository";
import type { User } from "../../domain/user/User";
import type { UserRepository } from "../../domain/user/UserRepository";
import type {
	ManualDocumentStore,
	ManualRepository,
} from "../manual/manualPorts";

export interface InquiryCandidateManualStep {
	tenantId: TenantId;
	manualId: ManualId;
	manualName: string;
	manualVersionNumber: number;
	stepNumber: number;
	instruction: string;
}

export interface InquiryManualNameReader {
	listManualNamesByTenant(input: {
		tenantId: TenantId;
	}): Promise<{ manualId: ManualId; manualName: string }[]>;
}

export interface InquiryReplyDraftWriterCitation {
	manualId: ManualId;
	manualVersionNumber: number;
	stepNumber: number;
}

export type InquiryReplyDraftWriterOutput =
	| { hasEvidence: false }
	| {
			hasEvidence: true;
			replyText: string;
			citedManualSteps: InquiryReplyDraftWriterCitation[];
	  };

export interface InquiryReplyDraftWriter {
	writeInquiryReplyDraft(input: {
		inquiryText: string;
		candidateManualSteps: InquiryCandidateManualStep[];
	}): Promise<InquiryReplyDraftWriterOutput>;
}

export interface InquiryUseCaseDependencies {
	inquiryRepository: InquiryRepository;
	userRepository: Pick<UserRepository, "listUsers">;
	positionRepository: Pick<PositionRepository, "listPositions">;
	roleRepository: Pick<RoleRepository, "listRoles">;
	manualRepository: Pick<ManualRepository, "listManualVersionsByTenantId">;
	manualDocumentStore: ManualDocumentStore;
	manualNameReader: InquiryManualNameReader;
	usageCountRepository: UsageCountRepository;
	inquiryReplyDraftWriter: InquiryReplyDraftWriter;
	newId: () => string;
	now: () => string;
}

export type InquiryVisibilityContext = {
	usersById: ReadonlyMap<UserId, User>;
	positions: Position[];
	roles: Role[];
};
