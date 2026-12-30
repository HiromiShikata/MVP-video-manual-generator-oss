import type { ManualId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";

export interface ManualReading {
	manualId: ManualId;
	manualVersionNumber: number;
	readerUserId: UserId;
	completedAt: UtcIso8601;
}

export type ManualReadingCreationResult =
	| { status: "ok"; reading: ManualReading }
	| { status: "error"; reason: "invalidManualVersionNumber" };

export const createManualReading = (
	input: ManualReading,
): ManualReadingCreationResult =>
	Number.isInteger(input.manualVersionNumber) && input.manualVersionNumber >= 1
		? { status: "ok", reading: input }
		: { status: "error", reason: "invalidManualVersionNumber" };

export const hasReadManualVersion = ({
	readings,
	manualId,
	manualVersionNumber,
	readerUserId,
}: {
	readings: ManualReading[];
	manualId: ManualId;
	manualVersionNumber: number;
	readerUserId: UserId;
}): boolean =>
	readings.some(
		(reading) =>
			reading.manualId === manualId &&
			reading.manualVersionNumber === manualVersionNumber &&
			reading.readerUserId === readerUserId,
	);
