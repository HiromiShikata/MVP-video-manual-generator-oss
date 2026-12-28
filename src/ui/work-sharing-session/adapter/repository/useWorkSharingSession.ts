import { useCallback, useEffect, useRef, useState } from "react";
import type { SharingConversationMessage } from "../../domain/WorkSharingSessionScreen";
import type { SharingSessionMode } from "../../domain/WorkSharingSessionScreen";
const messagesPath = (id: string) =>
	`/api/work-sharing-sessions/${encodeURIComponent(id)}/messages`;
const requestJson = async (
	url: string,
	init?: RequestInit,
): Promise<unknown> => {
	const response =
		init === undefined ? await fetch(url) : await fetch(url, init);
	if (!response.ok)
		throw new Error(`Request failed with status ${response.status}`);
	return response.json();
};
export const useWorkSharingSession = (
	id: string,
	sharingMode: SharingSessionMode,
	initialEnded = false,
) => {
	const [messages, setMessages] = useState<SharingConversationMessage[]>([]);
	const [chatDraft, setChatDraft] = useState("");
	const [aiReplyPending, setAiReplyPending] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [paused, setPaused] = useState(false);
	const [ended, setEnded] = useState(initialEnded);
	const pendingAiReplyCountRef = useRef<number | null>(null);
	const loadMessages = useCallback(async () => {
		const body = (await requestJson(messagesPath(id))) as Array<{
			sharingMessageId?: string;
			speaker: "user" | "ai";
			messageText: string;
			spokenAt: string;
		}>;
		setMessages(
			body.map((message, index) => ({
				sharingMessageId: message.sharingMessageId ?? `${id}-${index}`,
				speaker: message.speaker,
				speakerName: message.speaker === "ai" ? "AI" : "あなた",
				messageText: message.messageText,
				spokenAt: message.spokenAt,
			})),
		);
		const aiReplyCount = body.filter(
			(message) => message.speaker === "ai",
		).length;
		const pendingAiReplyCount = pendingAiReplyCountRef.current;
		if (pendingAiReplyCount !== null && aiReplyCount >= pendingAiReplyCount) {
			pendingAiReplyCountRef.current = null;
			setAiReplyPending(false);
		}
	}, [id]);
	useEffect(() => {
		void loadMessages().catch((error: unknown) =>
			setErrorMessage(error instanceof Error ? error.message : String(error)),
		);
	}, [loadMessages]);
	useEffect(() => {
		if (!aiReplyPending) return undefined;
		let attempts = 0;
		const timer = window.setInterval(() => {
			attempts += 1;
			void loadMessages().catch((error: unknown) =>
				setErrorMessage(error instanceof Error ? error.message : String(error)),
			);
			if (attempts >= 60) {
				window.clearInterval(timer);
				pendingAiReplyCountRef.current = null;
				setAiReplyPending(false);
			}
		}, 2000);
		return () => window.clearInterval(timer);
	}, [aiReplyPending, loadMessages]);
	const sendMessage = async (messageText: string) => {
		pendingAiReplyCountRef.current =
			messages.filter((message) => message.speaker === "ai").length + 1;
		setAiReplyPending(true);
		try {
			await requestJson(messagesPath(id), {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ messageText }),
			});
			setChatDraft("");
			window.setTimeout(() => {
				void loadMessages();
			}, 0);
		} catch (error) {
			pendingAiReplyCountRef.current = null;
			setAiReplyPending(false);
			setErrorMessage(error instanceof Error ? error.message : String(error));
		}
	};
	const endSharing = async () => {
		try {
			await requestJson(
				`/api/work-sharing-sessions/${encodeURIComponent(id)}/end`,
				{ method: "POST" },
			);
			setEnded(true);
		} catch (error) {
			setErrorMessage(error instanceof Error ? error.message : String(error));
		}
	};
	return {
		messages,
		chatDraft,
		setChatDraft,
		aiReplyPending,
		errorMessage,
		paused,
		ended,
		setPaused,
		sendMessage,
		endSharing,
	};
};
