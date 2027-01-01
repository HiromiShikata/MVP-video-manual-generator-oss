export class WorkNoteApiError extends Error {
	readonly status: number;
	readonly availableAt: string | null;

	constructor(
		status: number,
		message: string,
		availableAt: string | null = null,
	) {
		super(message);
		this.name = "WorkNoteApiError";
		this.status = status;
		this.availableAt = availableAt;
	}
}
