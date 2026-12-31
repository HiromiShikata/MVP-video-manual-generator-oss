import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { Inquiry } from "../../domain/inquiry/Inquiry";
import type { InquiryReplyDraft } from "../../domain/inquiry/InquiryReplyDraft";
import type {
	InquiryId,
	InquiryReplyDraftId,
	ManualId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { D1Database } from "./D1Database";
import { D1InquiryRepository } from "./D1InquiryRepository";

const HOOK_TIMEOUT_MILLISECONDS = 120_000;

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-inquiry-integration-"));
const migrationFiles = [
	"0001_schema.sql",
	"0003_manual.sql",
	"0018_inquiry.sql",
];

type Proxy = PlatformProxy<{ DB: D1Database }>;
let proxy: Proxy;

const tenant = "tenant-inquiry-1" as TenantId;
const otherTenant = "tenant-inquiry-2" as TenantId;
const user = "user-inquiry-1" as UserId;
const askedAt = "2026-12-31T01:00:00.000Z" as UtcIso8601;

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1Database }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	const statements = migrationFiles.flatMap((file) =>
		readFileSync(join(process.cwd(), "migrations", file), "utf8")
			.split(";")
			.map((statement) => statement.trim())
			.filter((statement) => statement.length > 0),
	);
	const isPragma = (statement: string) => /^PRAGMA\b/i.test(statement);
	for (const statement of statements.filter(isPragma))
		await proxy.env.DB.prepare(statement).run();
	const database = proxy.env.DB;
	if (database.batch === undefined)
		throw new Error("D1 batch is not available in the test database");
	await database.batch(
		statements
			.filter((statement) => !isPragma(statement))
			.map((statement) => database.prepare(statement)),
	);
	for (const tenantId of [tenant, otherTenant])
		await proxy.env.DB.prepare(
			"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)",
		)
			.bind(tenantId, `tenant ${tenantId}`)
			.run();
	await proxy.env.DB.prepare(
		"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
	)
		.bind(
			user,
			tenant,
			"Sample user",
			"sample-user@example.test",
			"hash",
			"active",
		)
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO manuals (manual_id, work_id) VALUES (?, ?)",
	)
		.bind("manual-inquiry-1", "work-inquiry-1")
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES (?, ?, ?, ?)",
	)
		.bind("manual-inquiry-1", 1, askedAt, "document")
		.run();
}, HOOK_TIMEOUT_MILLISECONDS);

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
}, HOOK_TIMEOUT_MILLISECONDS);

const inquiry = (overrides: Partial<Inquiry>): Inquiry => ({
	inquiryId: "inquiry-1" as InquiryId,
	tenantId: tenant,
	inquiryText: "How do I close the register?",
	askedByUserId: user,
	askedAt,
	status: "needsPersonReply",
	...overrides,
});

describe("D1InquiryRepository against a local D1 database", () => {
	it("round-trips an inquiry and keeps it inside its tenant", async () => {
		const repository = new D1InquiryRepository(proxy.env.DB);
		await repository.saveInquiry({ inquiry: inquiry({}) });
		expect(
			await repository.findInquiryById({
				tenantId: tenant,
				inquiryId: "inquiry-1" as InquiryId,
			}),
		).toEqual(inquiry({}));
		expect(
			await repository.findInquiryById({
				tenantId: otherTenant,
				inquiryId: "inquiry-1" as InquiryId,
			}),
		).toBeNull();
		expect(
			await repository.listInquiriesByTenant({ tenantId: tenant }),
		).toHaveLength(1);
		expect(
			await repository.listInquiriesByTenant({ tenantId: otherTenant }),
		).toHaveLength(0);
	});

	it("saves an AI draft with its cited steps, then records the approval", async () => {
		const repository = new D1InquiryRepository(proxy.env.DB);
		await repository.saveInquiry({
			inquiry: inquiry({ status: "aiDraftCreated" }),
		});
		const draft: InquiryReplyDraft = {
			inquiryReplyDraftId: "draft-1" as InquiryReplyDraftId,
			inquiryId: "inquiry-1" as InquiryId,
			tenantId: tenant,
			author: { kind: "ai" },
			replyText: "Press close after the last step.",
			createdAt: askedAt,
			citedManualSteps: [
				{
					tenantId: tenant,
					manualId: "manual-inquiry-1" as ManualId,
					manualVersionNumber: 1,
					stepNumber: 2,
				},
			],
			approvedByUserId: null,
		};
		await repository.saveInquiryReplyDraft({ draft });
		expect(
			await repository.findInquiryReplyDraftById({
				tenantId: tenant,
				inquiryReplyDraftId: "draft-1" as InquiryReplyDraftId,
			}),
		).toEqual(draft);

		await repository.saveInquiryReplyDraft({
			draft: { ...draft, approvedByUserId: user },
		});
		const listed = await repository.listInquiryReplyDraftsByInquiry({
			tenantId: tenant,
			inquiryId: "inquiry-1" as InquiryId,
		});
		expect(listed).toEqual([{ ...draft, approvedByUserId: user }]);
		expect(
			await repository.findInquiryReplyDraftById({
				tenantId: otherTenant,
				inquiryReplyDraftId: "draft-1" as InquiryReplyDraftId,
			}),
		).toBeNull();
	});
});
