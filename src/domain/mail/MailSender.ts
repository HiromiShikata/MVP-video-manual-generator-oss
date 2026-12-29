export type MailMessage = { to: string; subject: string; textBody: string };
export type MailSendResult =
	| { kind: "sent" }
	| { kind: "not-configured" }
	| {
			kind: "failed";
			reason: "rejected" | "temporarily-unavailable" | "network";
	  };
export interface MailSender {
	sendMail(message: MailMessage): Promise<MailSendResult>;
}
