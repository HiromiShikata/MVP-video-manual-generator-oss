import { useCallback, useEffect, useRef, useState } from "react";
import { ApiRequestError, apiFetch } from "../../../app/apiFetch";
import {
	actionFailedMessage,
	userFacingErrorMessage,
} from "../../../app/userFacingErrorMessage";
import type {
	SharingConversationMessage,
	SharingSessionMode,
} from "../../domain/WorkSharingSessionScreen";

const aiReplyPollIntervalMs = 500;
const aiReplyPollMaxAttempts = 240;
const messagesPath = (id: string) =>
	`/api/work-sharing-sessions/${encodeURIComponent(id)}/messages`;
const requestJson = async (
	url: string,
	init?: RequestInit,
): Promise<unknown> => {
	const response =
		init === undefined ? await apiFetch(url) : await apiFetch(url, init);
	if (!response.ok) throw new ApiRequestError(response.status);
	return response.json();
};
export const useWorkSharingSession = (
	id: string,
	sharingMode: SharingSessionMode,
	initialEnded = false,
	onSharingEnded?: () => void,
) => {
	const [messages, setMessages] = useState<SharingConversationMessage[]>([]);
	const [chatDraft, setChatDraft] = useState("");
	const [replyWindowOpen, setReplyWindowOpen] = useState(
		sharingMode === "chat",
	);
	const [aiReplyPending, setAiReplyPending] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [paused, setPaused] = useState(false);
	const [ended, setEnded] = useState(initialEnded);
	const replyWindowOpenRef = useRef(sharingMode === "chat");
	const replyPollAttemptsRef = useRef(0);
	const pollInFlightRef = useRef(false);
	const aiReplyCountRef = useRef(0);
	const lastSentTextRef = useRef("");
	const awaitedAiReplyCountRef = useRef<number | null>(null);
	const openReplyWindow = useCallback(() => {
		replyWindowOpenRef.current = true;
		replyPollAttemptsRef.current = 0;
		setReplyWindowOpen(true);
	}, []);
	const closeReplyWindow = useCallback(() => {
		replyWindowOpenRef.current = false;
		setReplyWindowOpen(false);
	}, []);
	const stopAiReplyWait = useCallback(() => {
		awaitedAiReplyCountRef.current = null;
		setAiReplyPending(false);
		closeReplyWindow();
	}, [closeReplyWindow]);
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
		const newestFromUser = body.at(-1)?.speaker === "user";
		const aiReplyCount = body.filter(
			(message) => message.speaker === "ai",
		).length;
		const userMessageCount = body.filter(
			(message) => message.speaker === "user",
		).length;
		aiReplyCountRef.current = aiReplyCount;
		const awaitedCount = awaitedAiReplyCountRef.current;
		if (awaitedCount !== null && aiReplyCount >= awaitedCount) {
			awaitedAiReplyCountRef.current = null;
			setAiReplyPending(false);
		}
		const aiReplyExpected =
			sharingMode === "chat" &&
			(newestFromUser || aiReplyCount < userMessageCount + 1);
		if (!aiReplyExpected) closeReplyWindow();
	}, [id, sharingMode, closeReplyWindow]);
	useEffect(() => {
		void loadMessages().catch((error: unknown) => {
			stopAiReplyWait();
			setErrorMessage(userFacingErrorMessage(error, actionFailedMessage));
		});
	}, [stopAiReplyWait, loadMessages]);
	useEffect(() => {
		if (!replyWindowOpen) return undefined;
		const timer = window.setInterval(() => {
			if (!replyWindowOpenRef.current) return;
			replyPollAttemptsRef.current += 1;
			if (!pollInFlightRef.current) {
				pollInFlightRef.current = true;
				loadMessages()
					.catch((error: unknown) =>
						setErrorMessage(userFacingErrorMessage(error, actionFailedMessage)),
					)
					.finally(() => {
						pollInFlightRef.current = false;
					});
			}
			if (replyPollAttemptsRef.current >= aiReplyPollMaxAttempts) {
				if (awaitedAiReplyCountRef.current !== null) {
					setErrorMessage("返信を作れませんでした。もう一度送ってください。");
					setChatDraft(lastSentTextRef.current);
				}
				stopAiReplyWait();
			}
		}, aiReplyPollIntervalMs);
		return () => window.clearInterval(timer);
	}, [stopAiReplyWait, loadMessages, replyWindowOpen]);
	const sendMessage = async (messageText: string) => {
		lastSentTextRef.current = messageText;
		awaitedAiReplyCountRef.current = aiReplyCountRef.current + 1;
		setAiReplyPending(true);
		openReplyWindow();
		try {
			await requestJson(messagesPath(id), {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ messageText }),
			});
			openReplyWindow();
			setChatDraft("");
			window.setTimeout(() => {
				void loadMessages();
			}, 0);
		} catch (error) {
			stopAiReplyWait();
			setErrorMessage(userFacingErrorMessage(error, actionFailedMessage));
		}
	};
	const endSharing = async () => {
		try {
			await requestJson(
				`/api/work-sharing-sessions/${encodeURIComponent(id)}/end`,
				{ method: "POST" },
			);
			setEnded(true);
			onSharingEnded?.();
		} catch (error) {
			setErrorMessage(userFacingErrorMessage(error, actionFailedMessage));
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
