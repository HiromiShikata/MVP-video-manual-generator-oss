export interface SharingMessage {
	workSharingSessionId: string;
	speaker: "user" | "ai";
	messageText: string;
	spokenAt: string;
}
