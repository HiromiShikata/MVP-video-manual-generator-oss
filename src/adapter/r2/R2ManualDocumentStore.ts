import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type { ManualId } from "../../domain/shared/ids";
import type { ManualDocumentStore } from "../../usecase/manual/manualPorts";

export type R2Like = {
	put(key: string, value: string): Promise<unknown>;
	get(key: string): Promise<{ text(): Promise<string> } | null>;
};

export const manualDocumentObjectKey = (input: {
	manualId: ManualId;
	manualVersionNumber: number;
}): string =>
	`manuals/${input.manualId}/versions/${input.manualVersionNumber}/document.json`;

export class R2ManualDocumentStore implements ManualDocumentStore {
	constructor(private readonly bucket: R2Like) {}

	async saveManualDocument(input: {
		manualId: ManualId;
		manualVersionNumber: number;
		document: ManualDocument;
	}): Promise<void> {
		await this.bucket.put(
			manualDocumentObjectKey(input),
			JSON.stringify(input.document),
		);
	}

	async findManualDocument(input: {
		manualId: ManualId;
		manualVersionNumber: number;
	}): Promise<ManualDocument | null> {
		const object = await this.bucket.get(manualDocumentObjectKey(input));
		if (!object) return null;
		const document = JSON.parse(await object.text()) as ManualDocument;
		return {
			...document,
			steps: document.steps.map((step) => ({
				...step,
				heading: step.heading ?? null,
			})),
		};
	}
}

export const createR2ManualDocumentStore = (
	bucket: unknown,
): R2ManualDocumentStore => new R2ManualDocumentStore(bucket as R2Like);
