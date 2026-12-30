import type { UserId } from "../shared/ids";
import type { Session } from "./Session";
export interface SessionRepository {
	saveSession(session: Session): Promise<void>;
	findUserIdBySessionTokenHash(input: {
		sessionTokenHash: string;
	}): Promise<UserId | null>;
	deleteSession(sessionTokenHash: string): Promise<void>;
	deleteOtherSessionsOfUser?(input: {
		userId: UserId;
		keepSessionTokenHash: string;
	}): Promise<void>;
}
