export const readRequestBodyWithinLimit = async (
	request: Request,
	maximumBytes: number,
): Promise<Uint8Array | null> => {
	const declaredLength = request.headers.get("content-length");
	if (declaredLength !== null && Number(declaredLength) > maximumBytes)
		return null;
	if (request.body === null) return new Uint8Array(0);
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let totalBytes = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		totalBytes += value.byteLength;
		if (totalBytes > maximumBytes) {
			await reader.cancel();
			return null;
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(totalBytes);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return bytes;
};
