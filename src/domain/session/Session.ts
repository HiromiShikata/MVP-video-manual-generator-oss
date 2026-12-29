import type { UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
export interface Session {
	sessionTokenHash: string;
	userId: UserId;
	expiresAt: UtcIso8601;
}
