import { describe, expect, it, vi } from "vitest";
import {
	AmazonSesMailSender,
	createMailSenderFromEnvironment,
} from "./AmazonSesMailSender";

const message = {
	to: "recipient@example.com",
	subject: "Subject",
	textBody: "Body",
};

describe("AmazonSesMailSender", () => {
	it("posts the SES contract with a valid signature", async () => {
		const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
			expect(init?.method).toBe("POST");
			expect(init?.headers).toMatchObject({
				"content-type": "application/json",
			});
			expect(JSON.parse(String(init?.body))).toEqual({
				FromEmailAddress: "sender@example.com",
				Destination: { ToAddresses: [message.to] },
				Content: {
					Simple: {
						Subject: { Data: message.subject, Charset: "UTF-8" },
						Body: { Text: { Data: message.textBody, Charset: "UTF-8" } },
					},
				},
			});
			expect((init?.headers as Record<string, string>).Authorization).toMatch(
				/^AWS4-HMAC-SHA256 /,
			);
			return new Response("fake-secret-response", { status: 200 });
		});
		expect(
			await new AmazonSesMailSender({
				accessKeyId: "AKID",
				secretAccessKey: "secret",
				senderAddress: "sender@example.com",
				endpoint: "https://ses.example.test",
				fetch: fetchMock,
				now: () => new Date("2026-12-28T00:00:00Z"),
			}).sendMail(message),
		).toEqual({ kind: "sent" });
	});

	it.each([
		{ label: "missing access key", accessKeyId: "" },
		{ label: "missing secret", secretAccessKey: "" },
		{ label: "missing sender", senderAddress: "" },
	])("does not call fetch when $label", async (missing) => {
		const fetchMock = vi.fn<typeof fetch>();
		const sender = createMailSenderFromEnvironment({
			SES_ACCESS_KEY_ID: missing.accessKeyId ?? "AKID",
			SES_SECRET_ACCESS_KEY: missing.secretAccessKey ?? "secret",
			MAIL_SENDER_ADDRESS: missing.senderAddress ?? "sender@example.com",
			SES_ENDPOINT: "https://ses.example.test",
		});
		const result = await (sender as AmazonSesMailSender).sendMail(message);
		expect(result).toEqual({ kind: "not-configured" });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it.each([
		{ status: 200, result: { kind: "sent" } },
		{ status: 400, result: { kind: "failed", reason: "rejected" } },
		{ status: 403, result: { kind: "failed", reason: "rejected" } },
		{
			status: 429,
			result: { kind: "failed", reason: "temporarily-unavailable" },
		},
		{
			status: 503,
			result: { kind: "failed", reason: "temporarily-unavailable" },
		},
	])(
		"maps HTTP $status without exposing response text",
		async ({ status, result }) => {
			const sender = new AmazonSesMailSender({
				accessKeyId: "AKID",
				secretAccessKey: "secret",
				senderAddress: "sender@example.com",
				fetch: vi.fn(async () => new Response("fake-secret", { status })),
			});
			const mapped = await sender.sendMail(message);
			expect(mapped).toEqual(result);
			expect(JSON.stringify(mapped)).not.toContain("fake-secret");
		},
	);

	it("maps a thrown fetch to a network failure", async () => {
		const sender = new AmazonSesMailSender({
			accessKeyId: "AKID",
			secretAccessKey: "secret",
			senderAddress: "sender@example.com",
			fetch: vi.fn(async () => {
				throw new Error("offline");
			}),
		});
		expect(await sender.sendMail(message)).toEqual({
			kind: "failed",
			reason: "network",
		});
	});
});

describe("createMailSenderFromEnvironment without keys", () => {
	it.each([
		{ SES_ACCESS_KEY_ID: "id", SES_SECRET_ACCESS_KEY: undefined },
		{ SES_ACCESS_KEY_ID: undefined, SES_SECRET_ACCESS_KEY: "secret" },
		{
			SES_ACCESS_KEY_ID: "id",
			SES_SECRET_ACCESS_KEY: "secret",
			MAIL_SENDER_ADDRESS: undefined,
		},
	])("reports not-configured and sends nothing for %j", async (partial) => {
		const sender = createMailSenderFromEnvironment({
			MAIL_SENDER_ADDRESS: "no-reply@example.test",
			...partial,
		});
		await expect(sender.sendMail(message)).resolves.toEqual({
			kind: "not-configured",
		});
	});
});
