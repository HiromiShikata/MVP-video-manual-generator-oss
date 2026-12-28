import { tokenFrom, tokenHash } from "../../application/sessionToken";
import type { User } from "../../domain/user/User";
import type { D1Database } from "./D1Database";
import { D1SessionRepository } from "./D1SessionRepository";
import { D1UserRepository } from "./D1UserRepository";

export const createD1ViewerResolver =
	(database: D1Database) =>
	async (request: Request): Promise<User | null> => {
		const rawToken = tokenFrom(request);
		if (rawToken === null) return null;
		const userId = await new D1SessionRepository(
			database,
		).findUserIdBySessionTokenHash({
			sessionTokenHash: await tokenHash(rawToken),
		});
		return userId === null
			? null
			: new D1UserRepository(database).findUserById(userId);
	};
