import type { MailSender } from "../../domain/mail/MailSender";
import type {
	OperatorErrorDigest,
	OperatorErrorDigestRepository,
} from "../../domain/operatorNotification/OperatorErrorDigestRepository";
import { buildOperatorErrorDigestMail } from "../../domain/operatorNotification/operatorErrorDigestMail";
import { utcDayOf } from "../../domain/operatorNotification/utcDay";
export const sendOperatorErrorDigests = async (deps: {
	digestRepository: OperatorErrorDigestRepository;
	mailSender: MailSender;
	operatorAddress: string | undefined;
	today: Date;
	logError: (message: string) => void;
}): Promise<{ sent: number; failed: number }> => {
	if (!deps.operatorAddress) return { sent: 0, failed: 0 };
	let sent = 0;
	let failed = 0;
	let digests: OperatorErrorDigest[];
	try {
		digests = await deps.digestRepository.listUnsentBefore({
			utcDay: utcDayOf(deps.today),
		});
	} catch (error) {
		deps.logError(error instanceof Error ? error.name : "Error");
		return { sent: 0, failed: 1 };
	}
	for (const digest of digests) {
		try {
			const result = await deps.mailSender.sendMail(
				buildOperatorErrorDigestMail({ to: deps.operatorAddress, digest }),
			);
			if (result.kind !== "sent") {
				failed++;
				deps.logError(result.kind === "failed" ? result.reason : result.kind);
				continue;
			}
			await deps.digestRepository.markSent({
				kind: digest.kind,
				utcDay: digest.utcDay,
				sentAt: deps.today,
			});
			sent++;
		} catch (error) {
			failed++;
			deps.logError(error instanceof Error ? error.name : "Error");
		}
	}
	return { sent, failed };
};
