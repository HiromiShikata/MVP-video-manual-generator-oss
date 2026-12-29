import type { MailMessage } from "../mail/MailSender";
import type { OperatorErrorDigest } from "./OperatorErrorDigestRepository";
import { operatorErrorKindLabels } from "./OperatorErrorKind";

export const buildOperatorErrorDigestMail = (input: {
	to: string;
	digest: OperatorErrorDigest;
}): MailMessage => {
	const label = operatorErrorKindLabels[input.digest.kind];
	return {
		to: input.to,
		subject: `[運営通知] ${label}（${input.digest.utcDay} UTC）`,
		textBody: [
			`種類: ${label}`,
			`UTC日: ${input.digest.utcDay}`,
			`発生回数: ${input.digest.occurrenceCount}`,
			`最初の発生: ${input.digest.firstOccurredAt.toISOString()}`,
			`最後の発生: ${input.digest.lastOccurredAt.toISOString()}`,
			"エラーメッセージや顧客の内容は含まれていません。",
		].join("\n"),
	};
};
