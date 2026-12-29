import type { ManualFeedback } from "../../domain/manual/ManualFeedback";
import { createManualFeedback } from "../../domain/manual/ManualFeedback";
import type { ManualId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import { checkManualAccess } from "./manualAccess";
import type {
	ConsumeDailyOperation,
	ManualLookup,
	ManualRepository,
} from "./manualPorts";

export type ManualFeedbackCreateDependencies = {
	manualLookup: ManualLookup;
	userDirectory: UserDirectory;
	featureFlags: ReadonlySet<string>;
	manualRepository: Pick<
		ManualRepository,
		"listManualVersionsByManualId" | "saveManualFeedback"
	>;
	consumeDailyOperation?: ConsumeDailyOperation;
};

export type ManualFeedbackCreateInput = {
	viewer: User;
	manualId: ManualId;
	manualVersionNumber: number;
	feedbackText: string;
	submittedAt: UtcIso8601;
};

export type ManualFeedbackCreateResult =
	| { status: "ok"; feedback: ManualFeedback }
	| { status: "notFound" }
	| { status: "notAllowed" }
	| { status: "versionNotFound" }
	| { status: "emptyFeedbackText" }
	| { status: "dailyLimitReached" };

export const manualFeedbackCreate = async (
	deps: ManualFeedbackCreateDependencies,
	input: ManualFeedbackCreateInput,
): Promise<ManualFeedbackCreateResult> => {
	const access = await checkManualAccess(
		deps,
		input.viewer,
		input.manualId,
		deps.featureFlags,
	);
	if (access !== "ok") return { status: access };
	const versions = await deps.manualRepository.listManualVersionsByManualId({
		manualId: input.manualId,
	});
	if (
		!versions.some(
			(version) => version.manualVersionNumber === input.manualVersionNumber,
		)
	)
		return { status: "versionNotFound" };
	const created = createManualFeedback({
		manualId: input.manualId,
		manualVersionNumber: input.manualVersionNumber,
		authorUserId: input.viewer.userId,
		submittedAt: input.submittedAt,
		feedbackText: input.feedbackText,
	});
	if (created.status === "error") return { status: "emptyFeedbackText" };
	if (deps.consumeDailyOperation !== undefined) {
		const consumed = await deps.consumeDailyOperation({
			userId: input.viewer.userId,
			operation: "regenerateManual",
			occurredAt: input.submittedAt,
		});
		if (consumed.status === "limitReached")
			return { status: "dailyLimitReached" };
	}
	await deps.manualRepository.saveManualFeedback(created.feedback);
	return { status: "ok", feedback: created.feedback };
};
