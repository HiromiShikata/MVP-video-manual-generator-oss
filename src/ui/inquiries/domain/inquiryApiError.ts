export class InquiryApiError extends Error {
	readonly status: number;
	readonly availableAt: string | null;

	constructor(
		status: number,
		message: string,
		availableAt: string | null = null,
	) {
		super(message);
		this.name = "InquiryApiError";
		this.status = status;
		this.availableAt = availableAt;
	}
}
