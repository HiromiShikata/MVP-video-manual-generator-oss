import type {
	MailMessage,
	MailSendResult,
	MailSender,
} from "../../domain/mail/MailSender";
import { signAwsRequest } from "./awsSigV4";
export type AmazonSesMailSenderOptions = {
	accessKeyId: string;
	secretAccessKey: string;
	senderAddress: string;
	endpoint?: string;
	fetch?: typeof fetch;
	now?: () => Date;
};
export class AmazonSesMailSender implements MailSender {
	private readonly options: AmazonSesMailSenderOptions;
	constructor(options: AmazonSesMailSenderOptions) {
		this.options = options;
	}
	async sendMail(message: MailMessage): Promise<MailSendResult> {
		const endpoint = `${this.options.endpoint ?? "https://email.ap-northeast-1.amazonaws.com"}/v2/email/outbound-emails`;
		const body = JSON.stringify({
			FromEmailAddress: this.options.senderAddress,
			Destination: { ToAddresses: [message.to] },
			Content: {
				Simple: {
					Subject: { Data: message.subject, Charset: "UTF-8" },
					Body: { Text: { Data: message.textBody, Charset: "UTF-8" } },
				},
			},
		});
		try {
			const headers = await signAwsRequest({
				method: "POST",
				url: endpoint,
				headers: { "content-type": "application/json" },
				body,
				accessKeyId: this.options.accessKeyId,
				secretAccessKey: this.options.secretAccessKey,
				region: "ap-northeast-1",
				service: "ses",
				now: this.options.now?.() ?? new Date(),
			});
			const response = await (this.options.fetch ?? fetch)(endpoint, {
				method: "POST",
				headers,
				body,
			});
			if (response.ok) return { kind: "sent" };
			return {
				kind: "failed",
				reason:
					response.status === 429 || response.status >= 500
						? "temporarily-unavailable"
						: "rejected",
			};
		} catch {
			return { kind: "failed", reason: "network" };
		}
	}
}
export const createMailSenderFromEnvironment = (environment: {
	SES_ACCESS_KEY_ID?: string;
	SES_SECRET_ACCESS_KEY?: string;
	MAIL_SENDER_ADDRESS?: string;
	SES_ENDPOINT?: string;
}): MailSender => {
	if (
		!environment.SES_ACCESS_KEY_ID ||
		!environment.SES_SECRET_ACCESS_KEY ||
		!environment.MAIL_SENDER_ADDRESS
	)
		return { sendMail: async () => ({ kind: "not-configured" }) };
	return new AmazonSesMailSender({
		accessKeyId: environment.SES_ACCESS_KEY_ID,
		secretAccessKey: environment.SES_SECRET_ACCESS_KEY,
		senderAddress: environment.MAIL_SENDER_ADDRESS,
		endpoint: environment.SES_ENDPOINT,
	});
};
