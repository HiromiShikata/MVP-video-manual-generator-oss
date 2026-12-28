class RequestBodyTooLargeError extends Error {}

export const readRequestBodyWithinLimit = async (
	request: Request,
	maximumBytes: number,
): Promise<Uint8Array | null> => {
	const declaredLength = request.headers.get("content-length");
	if (declaredLength !== null && Number(declaredLength) > maximumBytes)
		return null;
	if (request.body === null) return new Uint8Array(0);
	let totalBytes = 0;
	const limitedBody = request.body.pipeThrough(
		new TransformStream<Uint8Array, Uint8Array>({
			transform(chunk, controller) {
				totalBytes += chunk.byteLength;
				if (totalBytes > maximumBytes)
					controller.error(new RequestBodyTooLargeError());
				else controller.enqueue(chunk);
			},
		}),
	);
	try {
		return new Uint8Array(await new Response(limitedBody).arrayBuffer());
	} catch (error) {
		if (error instanceof RequestBodyTooLargeError) return null;
		throw error;
	}
};
