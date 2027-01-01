export class ManualUsageApiError extends Error {
	readonly status: number;

	constructor(status: number, message: string) {
		super(message);
		this.name = "ManualUsageApiError";
		this.status = status;
	}
}
