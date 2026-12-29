import { describe, expect, it } from "vitest";
import { buildPasswordResetMail } from "./passwordResetMail";

describe("password reset mail", () => {
	it("contains exactly the safe reset instructions", () => {
		const resetUrl = "https://host/password-reset/confirm?token=abc123";
		const mail = buildPasswordResetMail({ to: "user@example.com", resetUrl });
		expect(mail.subject).toBe("パスワードの再設定");
		expect(
			mail.textBody.match(
				/https:\/\/host\/password-reset\/confirm\?token=abc123/g,
			),
		).toHaveLength(1);
		expect(mail.textBody).toContain("30分");
		expect(mail.textBody).toContain("1回");
		expect(mail.textBody).toContain("心当たりがない場合");
		expect(mail.textBody.endsWith("このメールを無視してください。")).toBe(true);
		expect(mail.textBody.replaceAll(resetUrl, "")).not.toMatch(/password/i);
	});
});
