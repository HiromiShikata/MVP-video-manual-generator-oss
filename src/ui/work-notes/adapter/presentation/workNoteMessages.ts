import { formatUtcDateTime } from "../../../work-sharing-inbox/adapter/presentation/format";
import { WorkNoteApiError } from "../../domain/workNoteApiError";

export const formatAvailableAt = (availableAt: string): string => {
	return formatUtcDateTime(availableAt, "device");
};

export const describeWorkNoteError = (error: Error): string => {
	if (
		error instanceof WorkNoteApiError &&
		error.status === 429 &&
		error.availableAt !== null
	)
		return `${error.message}。${formatAvailableAt(error.availableAt)} 以降に使えます`;
	return error.message;
};
