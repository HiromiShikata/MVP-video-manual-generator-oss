import { describe, expect, it } from "vitest";
import { buildOperatorErrorDigestMail } from "./operatorErrorDigestMail";

describe("operator error digest mail", () => {
	it("renders only the safe fixed digest fields", () => {
		const mail = buildOperatorErrorDigestMail({
			to: "operator@example.com",
			digest: {
				kind: "password-reset-mail",
				utcDay: "2026-12-27",
				occurrenceCount: 3,
				firstOccurredAt: new Date("2026-12-27T01:02:03.000Z"),
				lastOccurredAt: new Date("2026-12-27T04:05:06.000Z"),
			},
		});
		expect(mail.subject).toContain("2026-12-27 UTC");
		expect(mail.textBody).toContain("2026-12-27");
		expect(mail.textBody).toContain("3");
		expect(mail.textBody).toContain("2026-12-27T01:02:03.000Z");
		expect(mail.textBody).toContain("2026-12-27T04:05:06.000Z");
		expect(mail.textBody).not.toMatch(
			/Bearer|https?:\/\/|password|token|stack|secret/i,
		);
	});
});
