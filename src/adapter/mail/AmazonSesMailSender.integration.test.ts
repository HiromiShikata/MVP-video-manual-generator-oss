import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { AmazonSesMailSender } from "./AmazonSesMailSender";

const encoder = new TextEncoder();
const toHex = (bytes: Uint8Array | ArrayBuffer): string =>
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
const verifySignature = async (
	request: import("node:http").IncomingMessage,
	body: string,
): Promise<boolean> => {
	const authorization = request.headers.authorization;
	if (typeof authorization !== "string") return false;
	const match = authorization.match(
		/^AWS4-HMAC-SHA256 Credential=([^,]+), SignedHeaders=([^,]+), Signature=([0-9a-f]+)$/,
	);
	if (!match) return false;
	const [, credential, signedHeadersValue, receivedSignature] = match;
	const [accessKeyId, dateStamp, region, service, terminal] =
		credential.split("/");
	if (
		accessKeyId !== "AKID" ||
		!dateStamp ||
		!region ||
		!service ||
		terminal !== "aws4_request"
	)
		return false;
	const signedHeaders = signedHeadersValue.split(";");
	const canonicalHeaders = signedHeaders
		.map((name) => {
			const value = request.headers[name];
			if (typeof value !== "string") return null;
			return `${name}:${value.trim().replace(/\s+/g, " ")}\n`;
		})
		.join("");
	if (canonicalHeaders.includes("null")) return false;
	const contentHash = request.headers["x-amz-content-sha256"];
	if (typeof contentHash !== "string") return false;
	const actualContentHash = toHex(
		await globalThis.crypto.subtle.digest(
			"SHA-256",
			encoder.encode(body) as BufferSource,
		),
	);
	if (contentHash !== actualContentHash) return false;
	const amzDate = request.headers["x-amz-date"];
	if (typeof amzDate !== "string") return false;
	const requestUrl = new URL(`http://localhost${request.url ?? "/"}`);
	const query = [...requestUrl.searchParams.entries()]
		.sort(([left], [right]) => left.localeCompare(right))
		.map(
			([key, value]) =>
				`${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
		)
		.join("&");
	const canonicalRequest = [
		request.method?.toUpperCase(),
		requestUrl.pathname || "/",
		query,
		canonicalHeaders,
		signedHeadersValue,
		contentHash,
	].join("\n");
	const scope = `${dateStamp}/${region}/${service}/aws4_request`;
	const stringToSign = [
		"AWS4-HMAC-SHA256",
		amzDate,
		scope,
		toHex(
			await globalThis.crypto.subtle.digest(
				"SHA-256",
				encoder.encode(canonicalRequest) as BufferSource,
			),
		),
	].join("\n");
	const dateKey = await hmac(encoder.encode("AWS4secret"), dateStamp);
	const regionKey = await hmac(dateKey, region);
	const serviceKey = await hmac(regionKey, service);
	const signingKey = await hmac(serviceKey, "aws4_request");
	const expectedSignature = toHex(await hmac(signingKey, stringToSign));
	return receivedSignature === expectedSignature;
};

describe("AmazonSesMailSender SES integration", () => {
	it("is accepted by a local SigV4-verifying endpoint and rejected with another secret", async () => {
		const server = createServer(async (request, response) => {
			const chunks: Buffer[] = [];
			for await (const chunk of request) chunks.push(Buffer.from(chunk));
			const valid = await verifySignature(
				request,
				Buffer.concat(chunks).toString(),
			);
			response.writeHead(valid ? 200 : 403).end();
		});
		await new Promise<void>((resolve) =>
			server.listen(0, "127.0.0.1", resolve),
		);
		const address = server.address();
		if (!address || typeof address === "string")
			throw new Error("server did not bind");
		try {
			const options = {
				accessKeyId: "AKID",
				senderAddress: "sender@example.com",
				endpoint: `http://127.0.0.1:${address.port}`,
				now: () => new Date("2026-12-28T00:00:00Z"),
			};
			expect(
				await new AmazonSesMailSender({
					...options,
					secretAccessKey: "secret",
				}).sendMail({
					to: "to@example.com",
					subject: "subject",
					textBody: "body",
				}),
			).toEqual({ kind: "sent" });
			expect(
				await new AmazonSesMailSender({
					...options,
					secretAccessKey: "wrong",
				}).sendMail({
					to: "to@example.com",
					subject: "subject",
					textBody: "body",
				}),
			).toEqual({ kind: "failed", reason: "rejected" });
		} finally {
			await new Promise<void>((resolve, reject) =>
				server.close((error) => (error ? reject(error) : resolve())),
			);
		}
	});
});
