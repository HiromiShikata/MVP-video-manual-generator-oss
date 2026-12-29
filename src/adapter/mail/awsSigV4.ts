const encoder = new TextEncoder();
const hex = (bytes: Uint8Array | ArrayBuffer): string =>
	Array.from(
		bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes),
		(byte) => byte.toString(16).padStart(2, "0"),
	).join("");
const hmac = async (key: Uint8Array, value: string): Promise<Uint8Array> => {
	const cryptoKey = await globalThis.crypto.subtle.importKey(
		"raw",
		key as BufferSource,
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	return new Uint8Array(
		await globalThis.crypto.subtle.sign(
			"HMAC",
			cryptoKey,
			encoder.encode(value) as BufferSource,
		),
	);
};
export const deriveSigningKey = async (input: {
	secretAccessKey: string;
	dateStamp: string;
	region: string;
	service: string;
}): Promise<Uint8Array> => {
	const date = await hmac(
		encoder.encode(`AWS4${input.secretAccessKey}`),
		input.dateStamp,
	);
	const region = await hmac(date, input.region);
	const service = await hmac(region, input.service);
	return hmac(service, "aws4_request");
};
export const signAwsRequest = async (input: {
	method: string;
	url: string;
	headers: Record<string, string>;
	body: string;
	accessKeyId: string;
	secretAccessKey: string;
	region: string;
	service: string;
	now: Date;
}): Promise<Record<string, string>> => {
	const url = new URL(input.url);
	const dateStamp = `${input.now.getUTCFullYear()}${String(input.now.getUTCMonth() + 1).padStart(2, "0")}${String(input.now.getUTCDate()).padStart(2, "0")}`;
	const amzDate = `${dateStamp}T${String(input.now.getUTCHours()).padStart(2, "0")}${String(input.now.getUTCMinutes()).padStart(2, "0")}${String(input.now.getUTCSeconds()).padStart(2, "0")}Z`;
	const bodyHash = hex(
		await globalThis.crypto.subtle.digest(
			"SHA-256",
			encoder.encode(input.body) as BufferSource,
		),
	);
	const headers = {
		...input.headers,
		host: url.host,
		"x-amz-date": amzDate,
		"x-amz-content-sha256": bodyHash,
	};
	const normalized = Object.entries(headers)
		.map(
			([name, value]) =>
				[name.toLowerCase(), value.trim().replace(/\s+/g, " ")] as const,
		)
		.sort(([a], [b]) => a.localeCompare(b));
	const signedHeaders = normalized.map(([name]) => name).join(";");
	const canonicalHeaders = normalized
		.map(([name, value]) => `${name}:${value}\n`)
		.join("");
	const path = url.pathname || "/";
	const query = [...url.searchParams.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(
			([key, value]) =>
				`${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
		)
		.join("&");
	const canonicalRequest = [
		input.method.toUpperCase(),
		path,
		query,
		canonicalHeaders,
		signedHeaders,
		bodyHash,
	].join("\n");
	const scope = `${dateStamp}/${input.region}/${input.service}/aws4_request`;
	const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${hex(await globalThis.crypto.subtle.digest("SHA-256", encoder.encode(canonicalRequest) as BufferSource))}`;
	const signature = hex(
		await hmac(
			await deriveSigningKey({
				secretAccessKey: input.secretAccessKey,
				dateStamp,
				region: input.region,
				service: input.service,
			}),
			stringToSign,
		),
	);
	return {
		...headers,
		Authorization: `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
	};
};
