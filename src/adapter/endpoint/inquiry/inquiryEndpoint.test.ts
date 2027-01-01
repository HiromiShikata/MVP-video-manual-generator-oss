import { describe, expect, it } from "vitest";
import type { ManualId, UserId } from "../../../domain/shared/ids";
import type { User } from "../../../domain/user/User";
import {
	InMemoryInquiryRepository,
	type InMemoryManualStore,
	makeDependencies,
	makeUser,
	ScriptedInquiryReplyDraftWriter,
	shareRoleId,
	tenantId,
} from "../../../usecase/inquiry/inquiryTestDoubles";
import { handleInquiryRequest, isInquiryPath } from "./inquiryEndpoint";

const alice = makeUser({ userId: "alice", displayName: "Test Asker" });
const aliceWithShare = makeUser({
	userId: "alice",
	roleIds: [shareRoleId],
	displayName: "Test Asker",
});

const jsonRequest = (method: string, path: string, body?: unknown) =>
	new Request(`http://localhost${path}`, {
		method,
		headers: { "Content-Type": "application/json" },
		body:
			body === undefined || method === "GET" ? undefined : JSON.stringify(body),
	});

const requireResponse = async (
	promise: Promise<Response | null>,
): Promise<Response> => {
	const response = await promise;
	if (response === null)
		throw new Error("expected the inquiry endpoint to handle the request");
	return response;
};

const endpointWith = (
	viewer: User | null,
	overrides: Parameters<typeof makeDependencies>[0] = {},
) => {
	const dependencies = makeDependencies({
		users: [alice, aliceWithShare],
		...overrides,
	});
	return {
		...dependencies,
		call: (request: Request) =>
			handleInquiryRequest(request, {
				viewerResolver: async () => viewer,
				useCase: dependencies.dependencies,
			}),
	};
};

describe("isInquiryPath", () => {
	it.each([
		{ path: "/api/inquiries", expected: true },
		{ path: "/api/inquiry-reply-drafts/d1/approve", expected: true },
		{ path: "/api/works", expected: false },
	])("$path -> $expected", ({ path, expected }) => {
		expect(isInquiryPath(path)).toBe(expected);
	});
});

describe("handleInquiryRequest", () => {
	it("returns null for a path outside the inquiry API", async () => {
		const { call } = endpointWith(alice);
		expect(await call(jsonRequest("GET", "/api/works"))).toBeNull();
	});

	it.each([
		{ method: "GET", path: "/api/inquiries" },
		{ method: "POST", path: "/api/inquiries" },
		{ method: "GET", path: "/api/inquiries/i1" },
		{ method: "POST", path: "/api/inquiries/i1/reply-drafts" },
		{ method: "POST", path: "/api/inquiry-reply-drafts/d1/approve" },
	])(
		"returns 401 without a viewer for $method $path",
		async ({ method, path }) => {
			const { call } = endpointWith(null);
			const response = await call(
				jsonRequest(
					method,
					path,
					method === "GET" ? undefined : { inquiryText: "x" },
				),
			);
			expect(response?.status).toBe(401);
		},
	);

	it.each([
		{ query: "limit=0" },
		{ query: "limit=101" },
		{ query: "limit=abc" },
		{ query: "offset=-1" },
	])("rejects invalid pagination $query with 400", async ({ query }) => {
		const { call } = endpointWith(alice);
		const response = await call(jsonRequest("GET", `/api/inquiries?${query}`));
		expect(response?.status).toBe(400);
	});

	it.each([
		{ label: "a body that is not JSON", body: undefined },
		{ label: "a body without inquiryText", body: { text: "x" } },
		{ label: "an empty inquiryText", body: { inquiryText: "  " } },
	])("rejects $label with 400 on create", async ({ body }) => {
		const { call } = endpointWith(alice);
		const request =
			body === undefined
				? new Request("http://localhost/api/inquiries", {
						method: "POST",
						body: "{",
					})
				: jsonRequest("POST", "/api/inquiries", body);
		const response = await call(request);
		expect(response?.status).toBe(400);
	});

	it("creates an inquiry and returns it with 201", async () => {
		const { call, inquiryRepository } = endpointWith(alice, { ids: ["i-new"] });
		const response = await call(
			jsonRequest("POST", "/api/inquiries", {
				inquiryText: "How do I close the register?",
			}),
		);
		expect(response?.status).toBe(201);
		const body = await response?.json();
		expect(body.inquiry).toMatchObject({
			inquiryId: "i-new",
			inquiryText: "How do I close the register?",
			askedByUserId: "alice",
			status: "needsPersonReply",
		});
		expect(inquiryRepository.inquiries.has("i-new")).toBe(true);
	});

	it("lists the visible inquiries with the pagination it used", async () => {
		const { call } = endpointWith(alice, { ids: ["i-new"] });
		await call(jsonRequest("POST", "/api/inquiries", { inquiryText: "Q1" }));
		const response = await call(
			jsonRequest("GET", "/api/inquiries?limit=5&offset=0"),
		);
		const body = await response?.json();
		expect(response?.status).toBe(200);
		expect(body).toMatchObject({ total: 1, limit: 5, offset: 0 });
		expect(body.inquiries).toHaveLength(1);
	});

	it("returns 404 for an inquiry the viewer cannot see", async () => {
		const repository = new InMemoryInquiryRepository();
		const { call } = endpointWith(alice, {
			inquiryRepository: repository,
			users: [alice, makeUser({ userId: "bob" })],
		});
		repository.inquiries.set("i3", {
			inquiryId: "i3" as never,
			tenantId,
			inquiryText: "Hidden",
			askedByUserId: "bob" as UserId,
			askedAt: "2026-12-31T01:00:00.000Z" as never,
			status: "needsPersonReply",
		});
		expect((await call(jsonRequest("GET", "/api/inquiries/i3")))?.status).toBe(
			404,
		);
	});

	it("returns 429 with availableAt when the daily limit is reached", async () => {
		const { call, usageCountRepository, manualStore } = endpointWith(alice);
		manualStore.names.set("m1" as ManualId, "Register closing");
		manualStore.versions.push({
			manualId: "m1" as ManualId,
			manualVersionNumber: 1,
			createdAt: "2026-12-31T01:00:00.000Z" as never,
			artifactKinds: ["document"],
			tenantId,
		});
		await manualStore.saveManualDocument({
			manualId: "m1" as ManualId,
			manualVersionNumber: 1,
			document: {
				manualId: "m1" as ManualId,
				manualVersionNumber: 1,
				prerequisites: [],
				completionCriteria: "done",
				steps: [
					{
						stepNumber: 1,
						instruction: "Open.",
						sceneRecordingId: "r" as never,
						sceneRecordingOffsetSeconds: 0,
					},
				],
			},
		});
		await usageCountRepository.saveUsageCount({
			userId: "alice" as UserId,
			usageDayJst: "2026-12-31",
			countedOperationCount: 10,
			dailyLimit: 10,
		});
		await call(jsonRequest("POST", "/api/inquiries", { inquiryText: "Q" }));
		const created = await (
			await requireResponse(call(jsonRequest("GET", "/api/inquiries?limit=1")))
		).json();
		const response = await call(
			jsonRequest(
				"POST",
				`/api/inquiries/${created.inquiries[0].inquiryId}/reply-drafts`,
			),
		);
		expect(response?.status).toBe(429);
		expect(await response?.json()).toEqual({
			error: "dailyLimitReached",
			availableAt: "2026-12-31T15:00:00.000Z",
		});
	});

	it("returns 502 when the AI output cites a step that was not given", async () => {
		const writer = new ScriptedInquiryReplyDraftWriter({
			hasEvidence: true,
			replyText: "Press close.",
			citedManualSteps: [
				{
					manualId: "missing" as ManualId,
					manualVersionNumber: 1,
					stepNumber: 1,
				},
			],
		});
		const { call, manualStore } = endpointWith(alice, { writer });
		manualStore.names.set("m1" as ManualId, "Register closing");
		manualStore.versions.push({
			manualId: "m1" as ManualId,
			manualVersionNumber: 1,
			createdAt: "2026-12-31T01:00:00.000Z" as never,
			artifactKinds: ["document"],
			tenantId,
		});
		await manualStore.saveManualDocument({
			manualId: "m1" as ManualId,
			manualVersionNumber: 1,
			document: {
				manualId: "m1" as ManualId,
				manualVersionNumber: 1,
				prerequisites: [],
				completionCriteria: "done",
				steps: [
					{
						stepNumber: 1,
						instruction: "Open.",
						sceneRecordingId: "r" as never,
						sceneRecordingOffsetSeconds: 0,
					},
				],
			},
		});
		await call(jsonRequest("POST", "/api/inquiries", { inquiryText: "Q" }));
		const created = await (
			await requireResponse(call(jsonRequest("GET", "/api/inquiries?limit=1")))
		).json();
		const response = await call(
			jsonRequest(
				"POST",
				`/api/inquiries/${created.inquiries[0].inquiryId}/reply-drafts`,
			),
		);
		expect(response?.status).toBe(502);
		expect(await response?.json()).toEqual({
			error: "aiOutputRejected",
			reason: "citationNotProvided",
		});
	});

	it("returns 403 when a viewer without shareKnowledge approves a draft", async () => {
		const { call, inquiryRepository } = endpointWith(alice);
		inquiryRepository.drafts.set("d1", {
			inquiryReplyDraftId: "d1" as never,
			inquiryId: "i1" as never,
			tenantId,
			author: { kind: "ai" },
			replyText: "Press close.",
			createdAt: "2026-12-31T01:00:00.000Z" as never,
			citedManualSteps: [
				{
					tenantId,
					manualId: "m1" as ManualId,
					manualVersionNumber: 1,
					stepNumber: 1,
				},
			],
			approvedByUserId: null,
		});
		inquiryRepository.inquiries.set("i1", {
			inquiryId: "i1" as never,
			tenantId,
			inquiryText: "Q",
			askedByUserId: "alice" as UserId,
			askedAt: "2026-12-31T01:00:00.000Z" as never,
			status: "aiDraftCreated",
		});
		expect(
			(await call(jsonRequest("POST", "/api/inquiry-reply-drafts/d1/approve")))
				?.status,
		).toBe(403);
	});

	it("saves a reply the person writes when the body carries replyText, without AI", async () => {
		const writer = new ScriptedInquiryReplyDraftWriter({ hasEvidence: false });
		const { call, usageCountRepository } = endpointWith(alice, {
			writer,
			ids: ["i-new", "d-person"],
		});
		await call(jsonRequest("POST", "/api/inquiries", { inquiryText: "Q" }));
		const response = await call(
			jsonRequest("POST", "/api/inquiries/i-new/reply-drafts", {
				replyText: "Call the front desk.",
			}),
		);
		expect(response?.status).toBe(201);
		const body = await response?.json();
		expect(body.replyDraft).toMatchObject({
			inquiryReplyDraftId: "d-person",
			author: { kind: "person", userId: "alice" },
			replyText: "Call the front desk.",
			citedManualSteps: [],
		});
		expect(usageCountRepository.counts.size).toBe(0);
	});

	it("rejects a reply-draft body that is not valid JSON with 400", async () => {
		const { call } = endpointWith(alice);
		const response = await call(
			new Request("http://localhost/api/inquiries/i1/reply-drafts", {
				method: "POST",
				body: "{",
			}),
		);
		expect(response?.status).toBe(400);
	});

	it("returns the manual name with each cited step of an AI draft", async () => {
		const writer = new ScriptedInquiryReplyDraftWriter({
			hasEvidence: true,
			replyText: "Press close.",
			citedManualSteps: [
				{ manualId: "m1" as ManualId, manualVersionNumber: 1, stepNumber: 1 },
			],
		});
		const { call, manualStore } = endpointWith(alice, {
			writer,
			ids: ["i-new", "d-ai"],
		});
		manualStore.names.set("m1" as ManualId, "Register closing");
		manualStore.versions.push({
			manualId: "m1" as ManualId,
			manualVersionNumber: 1,
			createdAt: "2026-12-31T01:00:00.000Z" as never,
			artifactKinds: ["document"],
			tenantId,
		});
		await manualStore.saveManualDocument({
			manualId: "m1" as ManualId,
			manualVersionNumber: 1,
			document: {
				manualId: "m1" as ManualId,
				manualVersionNumber: 1,
				prerequisites: [],
				completionCriteria: "done",
				steps: [
					{
						stepNumber: 1,
						instruction: "Open.",
						sceneRecordingId: "r" as never,
						sceneRecordingOffsetSeconds: 0,
					},
				],
			},
		});
		await call(jsonRequest("POST", "/api/inquiries", { inquiryText: "Q" }));
		const response = await call(
			jsonRequest("POST", "/api/inquiries/i-new/reply-drafts"),
		);
		expect(response?.status).toBe(201);
		const body = await response?.json();
		expect(body.replyDraft.citedManualSteps).toEqual([
			{
				manualId: "m1",
				manualName: "Register closing",
				manualVersionNumber: 1,
				stepNumber: 1,
				stepTitle: "Open.",
			},
		]);
	});

	it("returns 409 when approval is asked for an AI draft with no cited step", async () => {
		const { call, inquiryRepository } = endpointWith(aliceWithShare);
		inquiryRepository.drafts.set("d-empty", {
			inquiryReplyDraftId: "d-empty" as never,
			inquiryId: "i-empty" as never,
			tenantId,
			author: { kind: "ai" },
			replyText: "Press close.",
			createdAt: "2026-12-31T01:00:00.000Z" as never,
			citedManualSteps: [],
			approvedByUserId: null,
		});
		inquiryRepository.inquiries.set("i-empty", {
			inquiryId: "i-empty" as never,
			tenantId,
			inquiryText: "Q",
			askedByUserId: "alice" as UserId,
			askedAt: "2026-12-31T01:00:00.000Z" as never,
			status: "aiDraftCreated",
		});
		const response = await call(
			jsonRequest("POST", "/api/inquiry-reply-drafts/d-empty/approve"),
		);
		expect(response?.status).toBe(409);
		expect(await response?.json()).toEqual({ error: "noEvidence" });
	});
});

describe("display names and step titles in the inquiry responses", () => {
	const asker = makeUser({ userId: "asker", displayName: "Test Asker" });
	const approver = makeUser({
		userId: "approver",
		roleIds: [shareRoleId],
		displayName: "Test Approver",
	});

	const seedPublishedStep = async (manualStore: InMemoryManualStore) => {
		manualStore.names.set("m1" as ManualId, "Register closing");
		manualStore.versions.push({
			manualId: "m1" as ManualId,
			manualVersionNumber: 1,
			createdAt: "2026-12-31T01:00:00.000Z" as never,
			artifactKinds: ["document"],
			tenantId,
		});
		await manualStore.saveManualDocument({
			manualId: "m1" as ManualId,
			manualVersionNumber: 1,
			document: {
				manualId: "m1" as ManualId,
				manualVersionNumber: 1,
				prerequisites: [],
				completionCriteria: "done",
				steps: [
					{
						stepNumber: 1,
						instruction: "Open the drawer.",
						sceneRecordingId: "r" as never,
						sceneRecordingOffsetSeconds: 0,
					},
				],
			},
		});
	};

	it("returns the asker's display name on create, list and detail", async () => {
		const { call } = endpointWith(asker, {
			ids: ["i-named"],
			users: [asker, approver],
		});
		const created = await requireResponse(
			call(jsonRequest("POST", "/api/inquiries", { inquiryText: "Q" })),
		);
		expect((await created.json()).inquiry.askedByDisplayName).toBe(
			"Test Asker",
		);
		const listed = await (
			await requireResponse(call(jsonRequest("GET", "/api/inquiries")))
		).json();
		expect(listed.inquiries[0].askedByDisplayName).toBe("Test Asker");
		const detail = await (
			await requireResponse(call(jsonRequest("GET", "/api/inquiries/i-named")))
		).json();
		expect(Object.keys(detail).sort()).toEqual(["inquiry", "replyDrafts"]);
		expect(detail.inquiry.askedByDisplayName).toBe("Test Asker");
	});

	it("returns the step title of each cited step of an AI draft", async () => {
		const writer = new ScriptedInquiryReplyDraftWriter({
			hasEvidence: true,
			replyText: "Open the drawer first.",
			citedManualSteps: [
				{ manualId: "m1" as ManualId, manualVersionNumber: 1, stepNumber: 1 },
			],
		});
		const { call, manualStore } = endpointWith(asker, {
			writer,
			ids: ["i-title", "d-title"],
			users: [asker, approver],
		});
		await seedPublishedStep(manualStore);
		await call(jsonRequest("POST", "/api/inquiries", { inquiryText: "Q" }));
		const body = await (
			await requireResponse(
				call(jsonRequest("POST", "/api/inquiries/i-title/reply-drafts")),
			)
		).json();
		expect(body.replyDraft.citedManualSteps[0].stepTitle).toBe(
			"Open the drawer.",
		);
		expect(body.replyDraft.approvedByDisplayName).toBeNull();
	});

	it("returns the approver's display name after approval and null before", async () => {
		const { call, manualStore, inquiryRepository } = endpointWith(approver, {
			users: [asker, approver],
		});
		await seedPublishedStep(manualStore);
		inquiryRepository.drafts.set("d1", {
			inquiryReplyDraftId: "d1" as never,
			inquiryId: "i1" as never,
			tenantId,
			author: { kind: "ai" },
			replyText: "Open the drawer first.",
			createdAt: "2026-12-31T01:00:00.000Z" as never,
			citedManualSteps: [
				{
					tenantId,
					manualId: "m1" as ManualId,
					manualVersionNumber: 1,
					stepNumber: 1,
				},
			],
			approvedByUserId: null,
		});
		inquiryRepository.inquiries.set("i1", {
			inquiryId: "i1" as never,
			tenantId,
			inquiryText: "Q",
			askedByUserId: "approver" as UserId,
			askedAt: "2026-12-31T01:00:00.000Z" as never,
			status: "aiDraftCreated",
		});
		const before = await (
			await requireResponse(call(jsonRequest("GET", "/api/inquiries/i1")))
		).json();
		expect(before.replyDrafts[0].approvedByDisplayName).toBeNull();

		const approved = await requireResponse(
			call(jsonRequest("POST", "/api/inquiry-reply-drafts/d1/approve")),
		);
		expect(approved.status).toBe(200);
		const body = await approved.json();
		expect(body.replyDraft.approvedByDisplayName).toBe("Test Approver");
		expect(body.replyDraft.citedManualSteps[0].stepTitle).toBe(
			"Open the drawer.",
		);
	});
});

describe("inquiry creation by a viewer whose account is stopped", () => {
	it("returns 403 and saves nothing", async () => {
		const stopped = makeUser({
			userId: "stopped-user",
			accountStatus: "stopped",
			displayName: "Stopped User",
		});
		const { call, inquiryRepository } = endpointWith(stopped, {
			ids: ["i-stopped"],
			users: [stopped],
		});
		const response = await requireResponse(
			call(jsonRequest("POST", "/api/inquiries", { inquiryText: "Q" })),
		);
		expect(response.status).toBe(403);
		expect(await response.json()).toEqual({ error: "viewerNotActive" });
		expect(inquiryRepository.inquiries.has("i-stopped")).toBe(false);
	});
});
