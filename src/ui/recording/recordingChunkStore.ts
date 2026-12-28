export type RecordingChunk = {
	sequence: number;
	segmentSequenceNumber?: number;
	durationSeconds?: number;
	kind?: "video" | "audio";
	data: Blob;
};

export interface RecordingChunkStorage {
	appendChunk(
		recordingId: string,
		sequence: number,
		data: Blob,
		segmentSequenceNumber?: number,
		durationSeconds?: number,
		kind?: "video" | "audio",
	): Promise<void>;
	listChunks(recordingId: string): Promise<RecordingChunk[]>;
	deleteRecording(recordingId: string): Promise<void>;
	markRecordingStarted?(recordingId: string): Promise<void>;
	listRecordingIds?(): Promise<string[]>;
}

export type RecordingChunkStore = RecordingChunkStorage;

const ensureBlobText = (data: Blob): Blob => {
	if (typeof (data as Blob & { text?: unknown }).text === "function")
		return data;
	Object.defineProperty(data, "text", {
		configurable: true,
		value: () =>
			new Promise<string>((resolve, reject) => {
				const reader = new FileReader();
				reader.onload = () =>
					resolve(new TextDecoder().decode(reader.result as ArrayBuffer));
				reader.onerror = () => reject(reader.error);
				reader.readAsArrayBuffer(data);
			}),
	});
	return data;
};

export const createRecordingChunkStore = (
	storage: RecordingChunkStorage,
): RecordingChunkStore => ({
	appendChunk: (
		recordingId,
		sequence,
		data,
		segmentSequenceNumber,
		durationSeconds,
		kind,
	) =>
		storage.appendChunk(
			recordingId,
			sequence,
			data,
			segmentSequenceNumber,
			durationSeconds,
			kind,
		),
	listChunks: async (recordingId) =>
		[...(await storage.listChunks(recordingId))]
			.map((chunk) => ({
				...chunk,
				data: ensureBlobText(chunk.data),
			}))
			.sort((left, right) => left.sequence - right.sequence),
	deleteRecording: (recordingId) => storage.deleteRecording(recordingId),
	...(storage.markRecordingStarted === undefined
		? {}
		: {
				markRecordingStarted: (recordingId: string) =>
					storage.markRecordingStarted?.(recordingId) ?? Promise.resolve(),
			}),
	...(storage.listRecordingIds === undefined
		? {}
		: {
				listRecordingIds: () =>
					storage.listRecordingIds?.() ?? Promise.resolve([]),
			}),
});

const memoryChunks = new Map<string, Map<number, RecordingChunk>>();
const memoryRecordingMarkers = new Set<string>();
const memoryStorage: RecordingChunkStorage = {
	async appendChunk(
		recordingId,
		sequence,
		data,
		segmentSequenceNumber,
		durationSeconds,
		kind,
	) {
		const chunks =
			memoryChunks.get(recordingId) ?? new Map<number, RecordingChunk>();
		chunks.set(sequence, {
			sequence,
			data,
			segmentSequenceNumber,
			durationSeconds,
			kind,
		});
		memoryChunks.set(recordingId, chunks);
	},
	async listChunks(recordingId) {
		return [...(memoryChunks.get(recordingId)?.values() ?? [])];
	},
	async deleteRecording(recordingId) {
		memoryChunks.delete(recordingId);
		memoryRecordingMarkers.delete(recordingId);
	},
	async markRecordingStarted(recordingId) {
		memoryRecordingMarkers.add(recordingId);
	},
	async listRecordingIds() {
		return [...new Set([...memoryChunks.keys(), ...memoryRecordingMarkers])];
	},
};

const indexedDbStorage = (): RecordingChunkStorage => {
	if (typeof indexedDB === "undefined") return memoryStorage;
	const open = (): Promise<IDBDatabase> =>
		new Promise((resolve, reject) => {
			const request = indexedDB.open("recording-chunks", 2);
			request.onupgradeneeded = () => {
				const database = request.result;
				if (!database.objectStoreNames.contains("chunks"))
					database.createObjectStore("chunks", {
						keyPath: ["recordingId", "sequence"],
					});
				if (!database.objectStoreNames.contains("recordings"))
					database.createObjectStore("recordings", { keyPath: "recordingId" });
			};
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
	const transaction = async <T>(
		storeName: "chunks" | "recordings",
		mode: IDBTransactionMode,
		operation: (store: IDBObjectStore) => IDBRequest<T> | undefined,
	): Promise<T | undefined> => {
		const database = await open();
		return new Promise((resolve, reject) => {
			const request = operation(
				database.transaction(storeName, mode).objectStore(storeName),
			);
			if (request === undefined) {
				resolve(undefined);
				return;
			}
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
	};
	return {
		appendChunk: async (
			recordingId,
			sequence,
			data,
			segmentSequenceNumber,
			durationSeconds,
			kind,
		) => {
			await transaction("chunks", "readwrite", (store) =>
				store.put({
					recordingId,
					sequence,
					data,
					segmentSequenceNumber,
					durationSeconds,
					kind,
				}),
			);
		},
		listChunks: async (recordingId) => {
			const rows = await transaction<
				Array<{ sequence: number; data: Blob; kind?: "video" | "audio" }>
			>("chunks", "readonly", (store) => store.getAll());
			return (rows ?? [])
				.filter(
					(row) =>
						(row as { recordingId?: string }).recordingId === recordingId,
				)
				.map((row) => ({
					sequence: row.sequence,
					segmentSequenceNumber: (row as { segmentSequenceNumber?: number })
						.segmentSequenceNumber,
					durationSeconds: (row as { durationSeconds?: number })
						.durationSeconds,
					kind: row.kind,
					data: row.data,
				}));
		},
		deleteRecording: async (recordingId) => {
			const rows = await transaction<
				Array<{ recordingId: string; sequence: number }>
			>("chunks", "readonly", (store) => store.getAll());
			await Promise.all(
				(rows ?? [])
					.filter((row) => row.recordingId === recordingId)
					.map((row) =>
						transaction("chunks", "readwrite", (store) =>
							store.delete([row.recordingId, row.sequence]),
						),
					),
			);
			await transaction("recordings", "readwrite", (store) =>
				store.delete(recordingId),
			);
		},
		markRecordingStarted: async (recordingId) => {
			await transaction("recordings", "readwrite", (store) =>
				store.put({ recordingId }),
			);
		},
		listRecordingIds: async () => {
			const chunkRows = await transaction<Array<{ recordingId: string }>>(
				"chunks",
				"readonly",
				(store) => store.getAll(),
			);
			const markerRows = await transaction<Array<{ recordingId: string }>>(
				"recordings",
				"readonly",
				(store) => store.getAll(),
			);
			return [
				...new Set([
					...(chunkRows ?? []).map((row) => row.recordingId),
					...(markerRows ?? []).map((row) => row.recordingId),
				]),
			];
		},
	};
};

export const recordingChunkStore = createRecordingChunkStore(
	indexedDbStorage(),
);

export const planRecordingSalvage = (
	chunks: Array<{ sequence: number }>,
): { hasAnyChunk: boolean; orderedChunkCount: number } => ({
	hasAnyChunk: chunks.length > 0,
	orderedChunkCount: [...chunks].sort(
		(left, right) => left.sequence - right.sequence,
	).length,
});
