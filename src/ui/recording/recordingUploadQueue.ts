import { RecordingUploadRejectedError } from "./recordingApiClient";

export type RecordingUploadQueue = {
	readonly pending: RecordingUpload[];
	running: Promise<void> | null;
	abandoned: boolean;
	lastUploadError: unknown;
	rejectedUploadError: unknown;
	captureError: unknown;
};

type RecordingUpload = {
	readonly bytes: Blob;
	readonly upload: (bytes: Uint8Array) => Promise<void>;
};

const FIRST_RETRY_WAIT_MILLISECONDS = 1000;
const MAX_RETRY_WAIT_MILLISECONDS = 30000;
export const RECORDING_UPLOAD_FLUSH_DEADLINE_MILLISECONDS = 60000;

const waitMilliseconds = (milliseconds: number): Promise<void> =>
	new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

const retryWaitMilliseconds = (failureCount: number): number =>
	Math.min(
		FIRST_RETRY_WAIT_MILLISECONDS * 2 ** (failureCount - 1),
		MAX_RETRY_WAIT_MILLISECONDS,
	);

const blobBytes = async (blob: Blob): Promise<Uint8Array> => {
	if (typeof blob.arrayBuffer === "function")
		return new Uint8Array(await blob.arrayBuffer());
	for (const symbol of Object.getOwnPropertySymbols(blob)) {
		const implementation = (blob as unknown as Record<symbol, unknown>)[symbol];
		if (
			implementation !== null &&
			typeof implementation === "object" &&
			"_buffer" in implementation &&
			ArrayBuffer.isView(implementation._buffer)
		)
			return new Uint8Array(
				implementation._buffer.buffer,
				implementation._buffer.byteOffset,
				implementation._buffer.byteLength,
			);
	}
	if (typeof FileReader !== "undefined") {
		const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(reader.result as ArrayBuffer);
			reader.onerror = () => reject(reader.error);
			reader.readAsArrayBuffer(blob);
		});
		return new Uint8Array(buffer);
	}
	return new Uint8Array(await new Response(blob).arrayBuffer());
};

const uploadRecordingItem = async (
	queue: RecordingUploadQueue,
	item: RecordingUpload,
): Promise<boolean> => {
	let failureCount = 0;
	while (!queue.abandoned) {
		if (failureCount > 0)
			await waitMilliseconds(retryWaitMilliseconds(failureCount));
		if (queue.abandoned) return false;
		try {
			await item.upload(await blobBytes(item.bytes));
			return true;
		} catch (error) {
			queue.lastUploadError = error;
			if (error instanceof RecordingUploadRejectedError) {
				queue.rejectedUploadError ??= error;
				return true;
			}
			failureCount += 1;
		}
	}
	return false;
};

const drainRecordingUploadQueue = async (
	queue: RecordingUploadQueue,
): Promise<void> => {
	while (queue.pending[0] !== undefined) {
		const uploaded = await uploadRecordingItem(queue, queue.pending[0]);
		if (!uploaded) return;
		queue.pending.shift();
	}
};

export const createRecordingUploadQueue = (): RecordingUploadQueue => ({
	pending: [],
	running: null,
	abandoned: false,
	lastUploadError: undefined,
	rejectedUploadError: undefined,
	captureError: undefined,
});

export const enqueueRecordingUpload = (
	queue: RecordingUploadQueue,
	bytes: Blob,
	upload: (bytes: Uint8Array) => Promise<void>,
): void => {
	queue.pending.push({ bytes, upload });
	queue.running ??= drainRecordingUploadQueue(queue).finally(() => {
		queue.running = null;
	});
};

export const flushRecordingUploadQueue = async (
	queue: RecordingUploadQueue,
): Promise<boolean> => {
	let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<false>((resolve) => {
		deadlineTimer = setTimeout(
			() => resolve(false),
			RECORDING_UPLOAD_FLUSH_DEADLINE_MILLISECONDS,
		);
	});
	const drained = (queue.running ?? Promise.resolve()).then(
		() => queue.pending.length === 0,
	);
	const flushed = await Promise.race([drained, deadline]);
	clearTimeout(deadlineTimer);
	if (!flushed) queue.abandoned = true;
	return flushed;
};
