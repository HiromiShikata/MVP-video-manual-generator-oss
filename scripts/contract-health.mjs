import { spawn } from "node:child_process";
import net from "node:net";

const expectedBody = JSON.stringify({ status: "ok" });
const findFreePort = () => new Promise((resolve, reject) => {
	const portServer = net.createServer();
	portServer.once("error", reject);
	portServer.listen(0, "127.0.0.1", () => {
		const address = portServer.address();
		if (!address || typeof address === "string") {
			portServer.close(() => reject(new Error("Could not determine the free port.")));
			return;
		}
		portServer.close((error) => error ? reject(error) : resolve(address.port));
	});
});

let server;
let serverOutput = "";

const stopServer = () => {
	if (server && !server.killed && server.pid) {
		try {
			process.kill(-server.pid, "SIGTERM");
		} catch {
			server.kill("SIGTERM");
		}
	}
};

try {
	const port = await findFreePort();
	const healthUrl = `http://127.0.0.1:${port}/api/health`;
	server = spawn("pnpm", ["exec", "wrangler", "dev", "--local", "--port", String(port), "--ip", "127.0.0.1"], {
		stdio: ["ignore", "pipe", "pipe"],
		detached: true,
	});
	server.stdout.on("data", (chunk) => { serverOutput += chunk.toString(); });
	server.stderr.on("data", (chunk) => { serverOutput += chunk.toString(); });

	let response;
	const deadline = Date.now() + 60000;
	while (Date.now() < deadline) {
		try {
			response = await fetch(healthUrl);
			break;
		} catch {
			await new Promise((resolve) => setTimeout(resolve, 500));
		}
	}
	if (!response) throw new Error(`Health endpoint did not answer within 60 seconds.\n${serverOutput}`);
	if (response.status !== 200) throw new Error(`Expected status 200, received ${response.status}.`);
	if (!response.headers.get("content-type")?.startsWith("application/json")) {
		throw new Error(`Expected application/json content type, received ${response.headers.get("content-type")}.`);
	}
	const body = await response.text();
	if (body !== expectedBody) throw new Error(`Expected body ${expectedBody}, received ${body}.`);
	console.log("Contract health check passed.");
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	stopServer();
	process.exitCode = 1;
} finally {
	stopServer();
}
