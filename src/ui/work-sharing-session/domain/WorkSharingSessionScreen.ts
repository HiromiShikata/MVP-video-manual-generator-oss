export type SharingSessionMode = "voice" | "chat";

export type SharingSessionMethod = "newScreenShare" | "replayRecording";

export type SharingConversationMessage = {
	sharingMessageId: string;
	speaker: "user" | "ai";
	speakerName: string;
	messageText: string;
	spokenAt: string;
};
