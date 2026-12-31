import { createServer } from "node:http";

const port = Number(process.env.E2E_OPENAI_STUB_PORT ?? 8797);

const server = createServer((request, response) => {
	console.log(`${request.method ?? "UNKNOWN"} ${request.url ?? ""}`);
	if (request.method !== "POST" || request.url !== "/v1/responses") {
		response.writeHead(404);
		response.end();
		return;
	}

	request.on("data", () => {});
	request.on("end", () => {
		response.writeHead(200, { "Content-Type": "application/json" });
		response.end(
			JSON.stringify({
				output: [
					{
						type: "message",
						content: [{ type: "output_text", text: "E2E 共有の AI 返信" }],
					},
				],
			}),
		);
	});
});

server.listen(port, "127.0.0.1");
