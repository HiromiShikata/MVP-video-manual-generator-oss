import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiRequestError, apiFetch } from "../../../app/apiFetch";
import {
	actionFailedMessage,
	userFacingErrorMessage,
} from "../../../app/userFacingErrorMessage";
import type {
	WorkSharingRequestDetail,
	WorkSharingRequestInboxItem,
} from "../../domain/WorkSharingRequestInbox";
import {
	toWorkSharingRequestInboxItem,
	type WorkSharingRequestRecord,
	workSharingRequestTitle,
} from "./workSharingRequestInboxItem";

type SelectedWorkSharingRequestDetail = Omit<
	WorkSharingRequestDetail,
	"requestText" | "title"
> & {
	workId: string;
	workName?: string;
	requestText: string | null;
};
type WorkListResponse = { rows?: Array<{ workId: string; workName: string }> };
const fetchJson = async (url: string, init?: RequestInit): Promise<unknown> => {
	const response =
		init === undefined ? await apiFetch(url) : await apiFetch(url, init);
	if (!response.ok) throw new ApiRequestError(response.status);
	return response.json();
};

export const useWorkSharingRequestInbox = (
	selectedWorkSharingRequestId: string | null,
	onSessionStarted: (
		sessionId: string,
		sharingMode: "voice" | "chat",
		title: string,
		ended: boolean,
	) => void,
	// true when the skill-map flag is on: titles come from the server's workName.
	// false keeps the titles of the work list, as before the flag existed.
	workNameTitles = false,
) => {
	const [items, setItems] = useState<WorkSharingRequestInboxItem[]>([]);
	const [loaded, setLoaded] = useState(false);
	const [selectedDetail, setSelectedDetail] =
		useState<SelectedWorkSharingRequestDetail | null>(null);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [replyText, setReplyText] = useState("");
	const [workNames, setWorkNames] = useState<Record<string, string>>({});
	const selectedDetailIdRef = useRef<string | null>(null);
	const load = useCallback(async () => {
		try {
			const requests = (await fetchJson(
				"/api/work-sharing-requests",
			)) as WorkSharingRequestRecord[];
			if (workNameTitles) {
				setItems(requests.map(toWorkSharingRequestInboxItem));
				setLoaded(true);
				return;
			}
			let workBody: unknown = { rows: [] };
			try {
				workBody = await fetchJson("/api/works");
			} catch {
				workBody = { rows: [] };
			}
			const rows = (workBody as WorkListResponse).rows ?? [];
			const names = Object.fromEntries(
				rows.map((row) => [row.workId, row.workName]),
			);
			setWorkNames(names);
			setItems(
				requests.map((request) => ({
					workSharingRequestId: request.workSharingRequestId,
					title: workSharingRequestTitle(
						names[request.workId] ?? request.workId,
					),
					deliveredAt: request.deliveredAt,
					requestStatus: request.requestStatus,
					estimatedRequiredMinutes: request.estimatedRequiredMinutes,
				})),
			);
			setLoaded(true);
		} catch (error) {
			setErrorMessage(userFacingErrorMessage(error, actionFailedMessage));
		}
	}, [workNameTitles]);
	const derivedSelectedDetail = useMemo<WorkSharingRequestDetail | null>(
		() =>
			selectedDetail === null
				? null
				: workNameTitles
					? {
							...selectedDetail,
							title: workSharingRequestTitle(selectedDetail.workName ?? ""),
							requestText:
								selectedDetail.requestText ??
								`${selectedDetail.workName ?? ""}について、${selectedDetail.estimatedRequiredMinutes}分の手順を共有してください。`,
						}
					: {
							...selectedDetail,
							title: workSharingRequestTitle(
								selectedDetail.workName ??
									workNames[selectedDetail.workId] ??
									selectedDetail.workId,
							),
							requestText:
								selectedDetail.requestText ??
								`${selectedDetail.workName ?? workNames[selectedDetail.workId] ?? selectedDetail.workId}について、${selectedDetail.estimatedRequiredMinutes}分の手順を共有してください。`,
						},
		[selectedDetail, workNames, workNameTitles],
	);
	useEffect(() => {
		void load();
	}, [load]);
	const select = useCallback(async (workSharingRequestId: string) => {
		selectedDetailIdRef.current = workSharingRequestId;
		try {
			const body = (await fetchJson(
				`/api/work-sharing-requests/${encodeURIComponent(workSharingRequestId)}`,
			)) as Omit<WorkSharingRequestRecord, "workName"> & {
				requestText?: string;
				recordingClips?: WorkSharingRequestDetail["recordingClips"];
				workStatistics?: WorkSharingRequestDetail["workStatistics"];
				workName?: string;
			};
			let sharedSharingMode: WorkSharingRequestDetail["sharedSharingMode"] =
				null;
			if (body.requestStatus === "shared") {
				try {
					const session = (await fetchJson(
						`/api/work-sharing-requests/${encodeURIComponent(workSharingRequestId)}/sessions`,
					)) as { sharingMode?: "voice" | "chat" };
					sharedSharingMode = session.sharingMode ?? null;
				} catch (error) {
					setErrorMessage(userFacingErrorMessage(error, actionFailedMessage));
					sharedSharingMode = null;
				}
			}
			setSelectedDetail({
				workSharingRequestId: body.workSharingRequestId,
				workId: body.workId,
				workName: body.workName,
				deliveredAt: body.deliveredAt,
				requestStatus: body.requestStatus,
				estimatedRequiredMinutes: body.estimatedRequiredMinutes,
				requestText: body.requestText ?? null,
				recordingClips: body.recordingClips ?? [],
				workStatistics: body.workStatistics ?? null,
				sharedSharingMode,
			});
		} catch (error) {
			setErrorMessage(userFacingErrorMessage(error, actionFailedMessage));
		}
	}, []);
	useEffect(() => {
		if (selectedWorkSharingRequestId === null) {
			selectedDetailIdRef.current = null;
			setSelectedDetail(null);
			return;
		}
		if (selectedDetailIdRef.current === selectedWorkSharingRequestId) return;
		void select(selectedWorkSharingRequestId);
	}, [selectedWorkSharingRequestId, select]);
	const createSession = async (
		workSharingRequestId: string,
		sharingMode: "voice" | "chat",
	) =>
		(await fetchJson(
			`/api/work-sharing-requests/${encodeURIComponent(workSharingRequestId)}/sessions`,
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					sharingMode,
					sharingMethod: "newScreenShare",
				}),
			},
		)) as {
			workSharingSessionId: string;
			sharingMode: "voice" | "chat";
			endedAt: string | null;
		};
	const start = async (
		workSharingRequestId: string,
		sharingMode: "voice" | "chat",
	) => {
		try {
			let body: {
				workSharingSessionId: string;
				sharingMode: "voice" | "chat";
				endedAt: string | null;
			};
			try {
				body = await createSession(workSharingRequestId, sharingMode);
			} catch (error) {
				if (!(error instanceof ApiRequestError) || error.status !== 409)
					throw error;
				body = (await fetchJson(
					`/api/work-sharing-requests/${encodeURIComponent(workSharingRequestId)}/sessions`,
				)) as {
					workSharingSessionId: string;
					sharingMode: "voice" | "chat";
					endedAt: string | null;
				};
			}
			onSessionStarted(
				body.workSharingSessionId,
				body.sharingMode,
				derivedSelectedDetail?.title ?? "依頼",
				body.endedAt !== null,
			);
		} catch (error) {
			setErrorMessage(userFacingErrorMessage(error, actionFailedMessage));
		}
	};
	const sendReply = async (workSharingRequestId: string, text: string) => {
		if (text.trim() === "") return;
		try {
			let body: {
				workSharingSessionId: string;
				sharingMode: "voice" | "chat";
				endedAt: string | null;
			};
			try {
				body = await createSession(workSharingRequestId, "chat");
			} catch (error) {
				if (!(error instanceof ApiRequestError) || error.status !== 409)
					throw error;
				body = (await fetchJson(
					`/api/work-sharing-requests/${encodeURIComponent(workSharingRequestId)}/sessions`,
				)) as {
					workSharingSessionId: string;
					sharingMode: "voice" | "chat";
					endedAt: string | null;
				};
			}
			await fetchJson(
				`/api/work-sharing-sessions/${encodeURIComponent(body.workSharingSessionId)}/messages`,
				{
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ messageText: text }),
				},
			);
			onSessionStarted(
				body.workSharingSessionId,
				body.sharingMode,
				derivedSelectedDetail?.title ?? "依頼",
				body.endedAt !== null,
			);
		} catch (error) {
			setErrorMessage(userFacingErrorMessage(error, actionFailedMessage));
		}
	};
	return {
		items,
		loaded,
		selectedDetail: derivedSelectedDetail,
		errorMessage,
		replyText,
		setReplyText,
		select,
		reload: load,
		start,
		sendReply,
	};
};
