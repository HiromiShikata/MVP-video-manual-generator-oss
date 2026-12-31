import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
	WorkSharingRequestDetail,
	WorkSharingRequestInboxItem,
} from "../../domain/WorkSharingRequestInbox";
import {
	toWorkSharingRequestInboxItem,
	type WorkSharingRequestRecord,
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
class ApiRequestError extends Error {
	readonly status: number;

	constructor(status: number) {
		super(`Request failed with status ${status}`);
		this.status = status;
	}
}
const fetchJson = async (url: string, init?: RequestInit): Promise<unknown> => {
	const response =
		init === undefined ? await fetch(url) : await fetch(url, init);
	if (!response.ok) throw new ApiRequestError(response.status);
	return response.json();
};

const workLabelOf = (
	detail: { workId: string; workName?: string },
	workNames: Record<string, string>,
	workNameTitles: boolean,
): string =>
	workNameTitles
		? (detail.workName ?? "")
		: (detail.workName ?? workNames[detail.workId] ?? detail.workId);

export const useWorkSharingRequestInbox = (
	selectedWorkSharingRequestId: string | null,
	onSessionStarted: (
		sessionId: string,
		sharingMode: "voice" | "chat",
		title: string,
		ended: boolean,
	) => void,
	skillMapEnabled = false,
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
					title: names[request.workId] ?? request.workId,
					deliveredAt: request.deliveredAt,
					requestStatus: request.requestStatus,
					estimatedRequiredMinutes: request.estimatedRequiredMinutes,
				})),
			);
			setLoaded(true);
		} catch (error) {
			setErrorMessage(error instanceof Error ? error.message : String(error));
		}
	}, [workNameTitles]);
	const derivedSelectedDetail = useMemo<WorkSharingRequestDetail | null>(
		() =>
			selectedDetail === null
				? null
				: {
						...selectedDetail,
						title: workLabelOf(selectedDetail, workNames, workNameTitles),
						requestText:
							selectedDetail.requestText ??
							(skillMapEnabled
								? `「${workLabelOf(selectedDetail, workNames, workNameTitles)}」の手順を共有してください。見込みは ${selectedDetail.estimatedRequiredMinutes} 分です。`
								: `${workLabelOf(selectedDetail, workNames, workNameTitles)}について、${selectedDetail.estimatedRequiredMinutes}分の手順を共有してください。`),
					},
		[selectedDetail, skillMapEnabled, workNames, workNameTitles],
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
					setErrorMessage(
						error instanceof Error ? error.message : String(error),
					);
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
			setErrorMessage(error instanceof Error ? error.message : String(error));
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
			setErrorMessage(error instanceof Error ? error.message : String(error));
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
			setErrorMessage(error instanceof Error ? error.message : String(error));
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
		start,
		sendReply,
	};
};
