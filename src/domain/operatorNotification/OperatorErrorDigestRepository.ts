import type { OperatorErrorKind } from "./OperatorErrorKind";
export type OperatorErrorDigest = {
	kind: OperatorErrorKind;
	utcDay: string;
	occurrenceCount: number;
	firstOccurredAt: Date;
	lastOccurredAt: Date;
};
export interface OperatorErrorDigestRepository {
	recordOccurrence(input: {
		kind: OperatorErrorKind;
		occurredAt: Date;
	}): Promise<void>;
	listUnsentBefore(input: { utcDay: string }): Promise<OperatorErrorDigest[]>;
	markSent(input: {
		kind: OperatorErrorKind;
		utcDay: string;
		sentAt: Date;
	}): Promise<void>;
}
