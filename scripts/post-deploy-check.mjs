import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

export const MAX_ATTEMPTS = 6;
export const RETRY_INTERVAL_MILLISECONDS = 10000;

function referencedBundleAssets(html) {
	const assets = new Set();
	const pattern = /(?:src|href)=["'](\/assets\/[^"']+\.(?:js|css))["']/g;
	for (const match of html.matchAll(pattern)) assets.add(match[1]);
	return [...assets].sort();
}

export async function checkServedBundle(baseUrl, builtHtml, options = {}) {
	const expected = referencedBundleAssets(builtHtml);
	if (expected.length === 0) return { ok: false, reason: "no-built-assets" };
	const effective = { fetch, wait, ...options };
	const origin = baseUrl.replace(/\/$/, "");
	let served = [];
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
		try {
			const response = await effective.fetch(`${origin}/`);
			if (response.status === 200) served = referencedBundleAssets(await response.text());
			if (JSON.stringify(served) === JSON.stringify(expected)) return { ok: true };
		} catch {
			served = [];
		}
		if (attempt < MAX_ATTEMPTS)
			await effective.wait(RETRY_INTERVAL_MILLISECONDS);
	}
	return { ok: false, reason: "stale-bundle", expected, served };
}

export function checkHealthResponse(status, contentType, body) {
	if (status !== 200) return { ok: false, reason: "status" };
	if (!contentType?.startsWith("application/json"))
		return { ok: false, reason: "content-type" };
	if (body !== '{"status":"ok"}') return { ok: false, reason: "body" };
	return { ok: true };
}
checkHealthResponse.readsBody = true;

export function checkBaselineRetained(baselineIds, currentIds) {
	if (baselineIds === null) return { ok: true };
	const missingIds = baselineIds.filter((id) => !currentIds.includes(id));
	return missingIds.length > 0
		? { ok: false, reason: "dropped", missingIds }
		: { ok: true };
}

export function checkMediaResponse(status, contentType, byteLength) {
	if (status !== 200) return { ok: false, reason: "status" };
	if (!contentType?.startsWith("video/"))
		return { ok: false, reason: "content-type" };
	if (!(byteLength > 0)) return { ok: false, reason: "empty" };
	return { ok: true };
}
checkMediaResponse.readsBody = false;

function wait(milliseconds) {
	return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function readFirstChunkByteLength(response) {
	if (!response.body) return 0;
	const reader = response.body.getReader();
	const first = await reader.read();
	await reader.cancel();
	return first.done ? 0 : first.value.byteLength;
}

async function fetchCheck(dependencies, url, init, evaluate) {
	let lastReason = "network";
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
		try {
			const response = await dependencies.fetch(url, init);
			const contentType = response.headers.get("content-type");
			const result = evaluate.readsBody
				? evaluate(response.status, contentType, await response.text())
				: evaluate(
						response.status,
						contentType,
						await readFirstChunkByteLength(response),
					);
			process.stdout.write(
				`${url} attempt ${attempt}: ${response.status}${result.ok ? "" : ` (${result.reason})`}\n`,
			);
			if (result.ok) return result;
			lastReason = result.reason;
		} catch {
			process.stdout.write(`${url} attempt ${attempt}: network error\n`);
			lastReason = "network";
		}
		if (attempt < MAX_ATTEMPTS)
			await dependencies.wait(RETRY_INTERVAL_MILLISECONDS);
	}
	return { ok: false, reason: lastReason };
}

async function fetchRecordingMediaCheck(dependencies, url, init) {
	let lastReason = "network";
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
		try {
			const response = await dependencies.fetch(url, init);
			const contentType = response.headers.get("content-type");
			let result;
			if (response.status === 404) {
				result =
					contentType?.startsWith("application/json") &&
					(await response.text()) === '{"error":"noSegments"}'
						? { ok: true }
						: { ok: false, reason: "status" };
			} else {
				result = checkMediaResponse(
					response.status,
					contentType,
					await readFirstChunkByteLength(response),
				);
			}
			process.stdout.write(
				`${url} attempt ${attempt}: ${response.status}${result.ok ? "" : ` (${result.reason})`}\n`,
			);
			if (result.ok) return result;
			lastReason = result.reason;
		} catch {
			process.stdout.write(`${url} attempt ${attempt}: network error\n`);
			lastReason = "network";
		}
		if (attempt < MAX_ATTEMPTS)
			await dependencies.wait(RETRY_INTERVAL_MILLISECONDS);
	}
	return { ok: false, reason: lastReason };
}

function parseJsonResponse(status, contentType, body) {
	if (status < 200 || status >= 300) return { ok: false, reason: "status" };
	if (!contentType?.startsWith("application/json"))
		return { ok: false, reason: "content-type" };
	try {
		return { ok: true, value: JSON.parse(body) };
	} catch {
		return { ok: false, reason: "body" };
	}
}

function checkInvalidLoginResponse(status, contentType, body) {
	if (status !== 401) return { ok: false, reason: "status" };
	if (!contentType?.startsWith("application/json"))
		return { ok: false, reason: "content-type" };
	try {
		return JSON.parse(body)?.error === "invalidCredentials"
			? { ok: true }
			: { ok: false, reason: "body" };
	} catch {
		return { ok: false, reason: "body" };
	}
}
checkInvalidLoginResponse.readsBody = true;

function checkScreenResponse(status, contentType, byteLength) {
	if (status !== 200) return { ok: false, reason: "status" };
	if (!contentType?.startsWith("text/html"))
		return { ok: false, reason: "content-type" };
	if (!(byteLength > 0)) return { ok: false, reason: "empty" };
	return { ok: true };
}
checkScreenResponse.readsBody = false;

function checkRecordingsResponse(status, contentType, body) {
	const parsed = parseJsonResponse(status, contentType, body);
	if (!parsed.ok) return parsed;
	if (!Array.isArray(parsed.value?.recordings))
		return { ok: false, reason: "body" };
	const recordings = parsed.value.recordings;
	if (
		!recordings.every(
			(recording) =>
				typeof recording?.recordingId === "string" &&
				typeof recording?.recordingStatus === "string",
		)
	)
		return { ok: false, reason: "body" };
	return {
		ok: true,
		recordings,
		recordingIds: recordings.map((recording) => recording.recordingId),
	};
}
checkRecordingsResponse.readsBody = true;

async function createSession(baseUrl, credentials, dependencies) {
	let cookie;
	const sessionDependencies = {
		...dependencies,
		fetch: async (url, init) => {
			const response = await dependencies.fetch(url, init);
			cookie = response.headers.get("set-cookie");
			return response;
		},
	};
	const result = await fetchCheck(
		sessionDependencies,
		`${baseUrl}/api/sessions`,
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(credentials),
		},
		(status, contentType, body) => {
			const parsed = parseJsonResponse(status, contentType, body);
			if (!parsed.ok || status !== 201)
				return { ok: false, reason: parsed.reason ?? "status" };
			return cookie ? { ok: true } : { ok: false, reason: "cookie" };
		},
	);
	if (!result.ok) return result;
	const token = cookie.match(/(?:^|,\s*)session=([^;]+)/)?.[1];
	return token ? { ok: true, cookie: token } : { ok: false, reason: "cookie" };
}

export async function recordRecordingBaseline(baseUrl, options = {}) {
	const { credentials = null, ...dependencies } = options;
	const effective = { fetch, wait, ...dependencies };
	const origin = baseUrl.replace(/\/$/, "");
	const initial = await fetchCheck(
		effective,
		`${origin}/api/recordings`,
		undefined,
		(status, contentType, body) => {
			if (status === 404) return { ok: true, recordingIds: null };
			if (status === 401) return { ok: true, requiresLogin: true };
			if (status === 200) {
				const parsed = checkRecordingsResponse(status, contentType, body);
				return parsed.ok ? { ok: false, reason: "unauthenticated" } : parsed;
			}
			return checkRecordingsResponse(status, contentType, body);
		},
	);
	if (initial.ok && initial.recordingIds === null) return initial;
	if (!initial.ok) return initial;
	if (!credentials) return { ok: false, reason: "missing-credentials" };
	const session = await createSession(origin, credentials, effective);
	if (!session.ok) return { ok: false, reason: session.reason };
	const listed = await fetchCheck(
		effective,
		`${origin}/api/recordings`,
		{ headers: { cookie: `session=${session.cookie}` } },
		checkRecordingsResponse,
	);
	return listed.ok
		? { ok: true, recordingIds: listed.recordingIds }
		: { ok: false, reason: listed.reason };
}

export async function runPostDeployChecks(baseUrl, options = {}) {
	const { baselineRecordingIds, credentials = null, ...dependencies } = options;
	const effective = { fetch, wait, ...dependencies };
	const origin = baseUrl.replace(/\/$/, "");
	const health = await fetchCheck(
		effective,
		`${origin}/api/health`,
		undefined,
		checkHealthResponse,
	);
	if (!health.ok)
		return { ok: false, failedCheck: "/api/health", reason: health.reason };
	const probe = await fetchCheck(
		effective,
		`${origin}/api/sessions`,
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				loginEmail: "invalid@example.test",
				password: "invalid",
			}),
		},
		checkInvalidLoginResponse,
	);
	if (!probe.ok)
		return { ok: false, failedCheck: "/api/sessions", reason: probe.reason };
	const initial = await fetchCheck(
		effective,
		`${origin}/api/recordings`,
		undefined,
		(status, contentType, body) => {
			if (status === 404)
				return baselineRecordingIds === null
					? { ok: true, recordingsApi: "absent", listedRecordingCount: 0 }
					: { ok: false, reason: "status" };
			if (status === 401)
				return credentials
					? { ok: true, requiresLogin: true }
					: { ok: false, reason: "missing-credentials" };
			if (status === 200) return { ok: false, reason: "unauthenticated" };
			return { ok: false, reason: "status" };
		},
	);
	if (!initial.ok)
		return {
			ok: false,
			failedCheck: "/api/recordings",
			reason: initial.reason,
		};
	if (initial.recordingsApi === "absent") return initial;
	if (!credentials)
		return {
			ok: false,
			failedCheck: "/api/recordings",
			reason: "missing-credentials",
		};
	const session = await createSession(origin, credentials, effective);
	if (!session.ok)
		return { ok: false, failedCheck: "/api/sessions", reason: session.reason };
	const listed = await fetchCheck(
		effective,
		`${origin}/api/recordings`,
		{ headers: { cookie: `session=${session.cookie}` } },
		checkRecordingsResponse,
	);
	if (!listed.ok)
		return { ok: false, failedCheck: "/api/recordings", reason: listed.reason };
	const retained = checkBaselineRetained(
		baselineRecordingIds,
		listed.recordingIds,
	);
	if (!retained.ok)
		return {
			ok: false,
			failedCheck: "recording baseline",
			reason: retained.reason,
			missingIds: retained.missingIds,
		};
	for (const recording of listed.recordings) {
		if (recording.recordingStatus !== "saved") continue;
		const media = await fetchRecordingMediaCheck(
			effective,
			`${origin}/api/recordings/${recording.recordingId}/video`,
			{ headers: { cookie: `session=${session.cookie}` } },
		);
		if (!media.ok)
			return {
				ok: false,
				failedCheck: `/api/recordings/${recording.recordingId}/video`,
				reason: media.reason,
			};
	}
	return {
		ok: true,
		recordingsApi: "listed",
		listedRecordingCount: listed.recordings.length,
	};
}

export async function runPreDeployChecks(baseUrl, options = {}) {
	const effective = { fetch, wait, ...options };
	const origin = baseUrl.replace(/\/$/, "");
	const health = await fetchCheck(
		effective,
		`${origin}/api/health`,
		undefined,
		checkHealthResponse,
	);
	if (!health.ok)
		return { ok: false, failedCheck: "/api/health", reason: health.reason };
	const sessions = await fetchCheck(
		effective,
		`${origin}/api/sessions`,
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				loginEmail: "invalid@example.test",
				password: "invalid",
			}),
		},
		checkInvalidLoginResponse,
	);
	if (!sessions.ok)
		return { ok: false, failedCheck: "/api/sessions", reason: sessions.reason };
	const screen = await fetchCheck(
		effective,
		`${origin}/`,
		undefined,
		checkScreenResponse,
	);
	if (!screen.ok) return { ok: false, failedCheck: "/", reason: screen.reason };
	return { ok: true };
}

async function main() {
	const [command, baseUrl, filePath] = process.argv.slice(2);
	if (!baseUrl) throw new Error("Base URL is required");
	if (command === "preflight") {
		const result = await runPreDeployChecks(baseUrl);
		if (!result.ok) {
			process.stderr.write(
				`preflight failed at ${result.failedCheck}: ${result.reason}\n`,
			);
			process.exit(1);
		}
		process.stdout.write("preflight passed\n");
		return;
	}
	if (command === "bundle") {
		const result = await checkServedBundle(baseUrl, await readFile(filePath, "utf8"));
		if (!result.ok) {
			process.stderr.write(`bundle check failed: ${result.reason}\n`);
			process.exit(1);
		}
		process.stdout.write("bundle check passed\n");
		return;
	}
	if (!filePath) throw new Error("Baseline file path is required");
	const email = process.env.DEPLOY_CHECK_LOGIN_EMAIL ?? "";
	const password = process.env.DEPLOY_CHECK_LOGIN_PASSWORD ?? "";
	if ((email === "") !== (password === ""))
		throw new Error(
			"DEPLOY_CHECK_LOGIN_EMAIL and DEPLOY_CHECK_LOGIN_PASSWORD must be set together",
		);
	const credentials = email === "" ? null : { loginEmail: email, password };
	if (command === "snapshot") {
		const baseline = await recordRecordingBaseline(baseUrl, { credentials });
		if (!baseline.ok) {
			process.stderr.write(`recording baseline failed: ${baseline.reason}\n`);
			process.exit(1);
		}
		await mkdir(dirname(filePath), { recursive: true });
		await writeFile(
			filePath,
			`${JSON.stringify({ recordingIds: baseline.recordingIds })}\n`,
		);
		return;
	}
	if (command === "check") {
		const { recordingIds } = JSON.parse(await readFile(filePath, "utf8"));
		const result = await runPostDeployChecks(baseUrl, {
			baselineRecordingIds: recordingIds,
			credentials,
		});
		if (!result.ok) {
			process.stderr.write(
				`post-deploy check failed at ${result.failedCheck}: ${result.reason}\n`,
			);
			process.exit(1);
		}
		process.stdout.write(
			`post-deploy check passed: ${result.listedRecordingCount} recording(s)\n`,
		);
		return;
	}
	throw new Error("Command must be snapshot or check");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
	main().catch((error) => {
		process.stderr.write(`${error.message}\n`);
		process.exit(1);
	});
