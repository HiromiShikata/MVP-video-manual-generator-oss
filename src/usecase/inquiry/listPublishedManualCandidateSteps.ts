import { canViewManual } from "../../domain/manual/canViewManual";
import type { TenantId } from "../../domain/shared/ids";
import type { User } from "../../domain/user/User";
import type {
	ManualDocumentStore,
	ManualRepository,
} from "../manual/manualPorts";
import type {
	InquiryCandidateManualStep,
	InquiryManualNameReader,
} from "./inquiryPorts";

export const listPublishedManualCandidateSteps = async (input: {
	viewer: User;
	tenantId: TenantId;
	manualRepository: Pick<ManualRepository, "listManualVersionsByTenantId">;
	manualDocumentStore: ManualDocumentStore;
	manualNameReader: InquiryManualNameReader;
}): Promise<InquiryCandidateManualStep[]> => {
	if (!canViewManual({ viewer: input.viewer, manualTenantId: input.tenantId }))
		return [];
	const versions =
		(await input.manualRepository.listManualVersionsByTenantId?.({
			tenantId: input.tenantId,
		})) ?? [];
	const manualNames = new Map(
		(
			await input.manualNameReader.listManualNamesByTenant({
				tenantId: input.tenantId,
			})
		).map((entry) => [entry.manualId, entry.manualName]),
	);
	const steps: InquiryCandidateManualStep[] = [];
	for (const version of versions) {
		const manualName = manualNames.get(version.manualId);
		if (manualName === undefined) continue;
		if (!version.artifactKinds.includes("document")) continue;
		const document = await input.manualDocumentStore.findManualDocument({
			manualId: version.manualId,
			manualVersionNumber: version.manualVersionNumber,
		});
		if (document === null) continue;
		for (const step of document.steps)
			steps.push({
				tenantId: input.tenantId,
				manualId: version.manualId,
				manualName,
				manualVersionNumber: version.manualVersionNumber,
				stepNumber: step.stepNumber,
				instruction: step.instruction,
			});
	}
	return steps;
};
