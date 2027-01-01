import { createServer } from "node:http";

const port = Number(process.env.E2E_OPENAI_STUB_PORT ?? 8797);

const transcriptText = "注文番号の欄を先に見ると、差し戻しが減る。";
const evidenceKeyword = "注文番号";

const sendJson = (response, body) => {
	response.writeHead(200, { "Content-Type": "application/json" });
	response.end(JSON.stringify(body));
};

const sendOutputText = (response, text) =>
	sendJson(response, {
		output: [{ type: "message", content: [{ type: "output_text", text }] }],
	});

const manualDraftOutput = (body) => {
	const { workNotes } = JSON.parse(body.input);
	return {
		prerequisites: [],
		steps: workNotes.map((workNote) => ({
			stepTitle: "メモの内容を確かめる",
			stepBody: workNote.noteText,
			citedWorkNoteIds: [workNote.workNoteId],
		})),
		completionCriteria: ["差し戻しがない"],
	};
};

const inquiryReplyOutput = (body) => {
	const [inquiryPart, stepPart = ""] = body.input.split("手順の一覧:");
	const citation = stepPart
		.split("\n")
		.filter((line) => line.includes(evidenceKeyword))
		.map((line) =>
			/manualId: (\S+), manualVersionNumber: (\d+), stepNumber: (\d+)/.exec(
				line,
			),
		)
		.find((match) => match !== null);
	if (!inquiryPart.includes(evidenceKeyword) || citation === undefined)
		return { hasEvidence: false, replyText: "", citedManualSteps: [] };
	return {
		hasEvidence: true,
		replyText: "注文番号の欄を先に確かめてください。",
		citedManualSteps: [
			{
				manualId: citation[1],
				manualVersionNumber: Number(citation[2]),
				stepNumber: Number(citation[3]),
			},
		],
	};
};

const responseTextFor = (body) => {
	if (body.text?.format?.name === "manual_draft")
		return JSON.stringify(manualDraftOutput(body));
	if (body.instructions?.includes("問い合わせへの回答案"))
		return JSON.stringify(inquiryReplyOutput(body));
	return "E2E 共有の AI 返信";
};

const server = createServer((request, response) => {
	console.log(`${request.method ?? "UNKNOWN"} ${request.url ?? ""}`);
	const isTranscription = request.url?.endsWith("/audio/transcriptions");
	if (
		request.method !== "POST" ||
		(request.url !== "/v1/responses" && !isTranscription)
	) {
		response.writeHead(404);
		response.end();
		return;
	}

	const chunks = [];
	request.on("data", (chunk) => chunks.push(chunk));
	request.on("end", () => {
		if (isTranscription) {
			sendJson(response, { text: transcriptText });
			return;
		}
		const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
		sendOutputText(response, responseTextFor(body));
	});
});

server.listen(port, "127.0.0.1");
