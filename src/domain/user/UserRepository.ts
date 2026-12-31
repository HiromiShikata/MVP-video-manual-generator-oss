import type { TenantId, UserId } from "../shared/ids";
import type { User } from "./User";

export interface UserRepository {
	findCredentialByLoginEmail(
		loginEmail: string,
	): Promise<{ user: User; passwordHash: string } | null>;
	findUserById(userId: UserId): Promise<User | null>;
	listUsers(filter: { tenantId: TenantId | null }): Promise<User[]>;
	saveUser(input: { user: User; passwordHash: string }): Promise<void>;
	updateUserAssignments(input: { user: User }): Promise<void>;
	updateDisplayName?(input: {
		userId: UserId;
		displayName: string;
	}): Promise<void>;
	updatePasswordHash?(input: {
		userId: UserId;
		passwordHash: string;
	}): Promise<void>;
	saveUsers(entries: { user: User; passwordHash: string }[]): Promise<void>;
}
