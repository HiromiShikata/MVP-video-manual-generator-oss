import type { User } from "../user/User";
import type { WorkSharingRequest } from "./WorkSharingRequest";

export interface SharingConversationVisibilityInput {
	viewer: User;
	request: WorkSharingRequest;
}

export const canViewSharingConversation = ({
	viewer,
	request,
}: SharingConversationVisibilityInput): boolean =>
	viewer.accountStatus === "active" &&
	viewer.userId === request.recipientUserId;
