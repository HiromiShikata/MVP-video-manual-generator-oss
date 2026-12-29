import type { VideoEditInstruction } from "../../domain/manual/VideoEditInstruction";
import { createVideoEditInstruction } from "../../domain/manual/VideoEditInstruction";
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

export type VideoEditInstructionCreateDependencies = {
	manualLookup: ManualLookup;
	userDirectory: UserDirectory;
	featureFlags: ReadonlySet<string>;
	manualRepository: Pick<
		ManualRepository,
		"listManualVersionsByManualId" | "saveVideoEditInstruction"
	>;
	consumeDailyOperation: ConsumeDailyOperation;
};

export type VideoEditInstructionCreateInput = {
	viewer: User;
	manualId: ManualId;
	manualVersionNumber: number;
	editAction: string;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
	occurredAt: UtcIso8601;
};

export type VideoEditInstructionCreateResult =
	| { status: "ok"; instruction: VideoEditInstruction }
	| { status: "notFound" }
	| { status: "notAllowed" }
	| { status: "versionNotFound" }
	| {
			status: "error";
			reason:
				| "unknownEditAction"
				| "negativeOffset"
				| "invalidRange"
				| "dailyLimitReached";
	  };

export const videoEditInstructionCreate = async (
	deps: VideoEditInstructionCreateDependencies,
	input: VideoEditInstructionCreateInput,
): Promise<VideoEditInstructionCreateResult> => {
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
	const created = createVideoEditInstruction({
		manualId: input.manualId,
		manualVersionNumber: input.manualVersionNumber,
		editAction: input.editAction,
		startOffsetSeconds: input.startOffsetSeconds,
		endOffsetSeconds: input.endOffsetSeconds,
	});
	if (created.status === "error") return created;
	const counted = await deps.consumeDailyOperation({
		userId: input.viewer.userId,
		operation: "requestVideoEdit",
		occurredAt: input.occurredAt,
	});
	if (counted.status === "limitReached")
		return { status: "error", reason: "dailyLimitReached" };
	await deps.manualRepository.saveVideoEditInstruction(created.instruction);
	return { status: "ok", instruction: created.instruction };
};
