import { WorkNoteApiError } from "../../domain/workNoteApiError";

const pad = (value: number): string => String(value).padStart(2, "0");

export const formatAvailableAt = (availableAt: string): string => {
	const date = new Date(availableAt);
	return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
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
