import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { deriveSigningKey, signAwsRequest } from "./awsSigV4";

const hex = (value: Uint8Array) => Buffer.from(value).toString("hex");

describe("AWS SigV4", () => {
	it("derives the documented signing key", async () => {
		expect(
			hex(
				await deriveSigningKey({
					secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
					dateStamp: "20150830",
					region: "us-east-1",
					service: "iam",
				}),
			),
		).toBe("c4afb1cc5771d871763a393e44b703571b55cc28424d1a5e86da6ed3c154a4b9");
	});

	it("returns independently verifiable signed headers", async () => {
		const body = JSON.stringify({ Action: "ListUsers" });
		const headers = await signAwsRequest({
			method: "POST",
			url: "https://iam.amazonaws.com/",
			headers: { "content-type": "application/x-www-form-urlencoded" },
			body,
			accessKeyId: "AKIDEXAMPLE",
			secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
			region: "us-east-1",
			service: "iam",
			now: new Date("2015-08-30T12:36:00Z"),
		});
		const bodyHash = createHash("sha256").update(body).digest("hex");
		const canonicalHeaders = `content-type:${headers["content-type"]}\nhost:iam.amazonaws.com\nx-amz-content-sha256:${bodyHash}\nx-amz-date:${headers["x-amz-date"]}\n`;
		const canonicalRequest = [
			"POST",
			"/",
			"",
			canonicalHeaders,
			"content-type;host;x-amz-content-sha256;x-amz-date",
			bodyHash,
		].join("\n");
		const scope = "20150830/us-east-1/iam/aws4_request";
		const stringToSign = `AWS4-HMAC-SHA256\n${headers["x-amz-date"]}\n${scope}\n${createHash("sha256").update(canonicalRequest).digest("hex")}`;
		const kDate = createHmac(
			"sha256",
			`AWS4${"wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY"}`,
		)
			.update("20150830")
			.digest();
		const kRegion = createHmac("sha256", kDate).update("us-east-1").digest();
		const kService = createHmac("sha256", kRegion).update("iam").digest();
		const signingKey = createHmac("sha256", kService)
			.update("aws4_request")
			.digest();
		const signature = createHmac("sha256", signingKey)
			.update(stringToSign)
			.digest("hex");
		expect(headers.Authorization).toContain(`Signature=${signature}`);
	});
});
