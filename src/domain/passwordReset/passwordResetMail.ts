import type { MailMessage } from "../mail/MailSender";

export const buildPasswordResetMail = (input: {
	to: string;
	resetUrl: string;
}): MailMessage => ({
	to: input.to,
	subject: "パスワードの再設定",
	textBody: `パスワードを再設定するには、次のリンクを開いてください。\n${input.resetUrl}\nこのリンクは30分間有効で、1回だけ使用できます。\n心当たりがない場合は、このメールを無視してください。`,
});
