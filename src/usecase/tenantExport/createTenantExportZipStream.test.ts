import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { createTenantExportZipStream } from "./createTenantExportZipStream";

const readStream = async (stream: ReadableStream<Uint8Array>) => {
	const reader = stream.getReader();
	const chunks: Uint8Array[] = [];
	for (;;) {
		const result = await reader.read();
		if (result.done) break;
		chunks.push(result.value);
	}
	const bytes = new Uint8Array(
		chunks.reduce((size, chunk) => size + chunk.length, 0),
	);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.length;
	}
	return bytes;
};
const object = (body: Uint8Array) => ({
	body: new ReadableStream({
		start(controller) {
			controller.enqueue(body);
			controller.close();
		},
	}),
	arrayBuffer: async () => {
		throw new Error("arrayBuffer must not be used");
	},
	text: async () => {
		throw new Error("text must not be used");
	},
});

describe("createTenantExportZipStream", () => {
	it("streams allow-listed JSON and object entries without exposing credentials", async () => {
		const bodies = {
			recording: new Uint8Array([1, 2]),
			edited: new Uint8Array([3, 4]),
		};
		const dependencies = {
			userRepository: {
				listUsers: async () => [
					{
						userId: "user-1",
						tenantId: "tenant-1",
						displayName: "Alice",
						loginEmail: "a@example.com",
						passwordHash: "secret",
						sessionToken: "token",
						twoFactorSecret: "2fa",
					},
				],
			},
			organizationRepository: {
				listOrganizations: async () => [
					{
						organizationId: "org-1",
						tenantId: "tenant-1",
						organizationName: "Org",
					},
				],
			},
			positionRepository: {
				listPositions: async () => [
					{
						positionId: "position-1",
						tenantId: "tenant-1",
						positionName: "Role",
					},
				],
			},
			roleRepository: {
				listRoles: async () => [
					{ roleId: "role-1", tenantId: "tenant-1", roleName: "Owner" },
				],
			},
			workRepository: { listWorks: async () => [] },
			manualRepository: { listManuals: async () => [] },
			objectStore: {
				listTenantObjects: async () => [
					{
						key: "recordings/recording-1/a.webm",
						object: object(bodies.recording),
					},
					{
						key: "manuals/manual-1/versions/1/edited.webm",
						object: object(bodies.edited),
					},
				],
			},
		};
		const entries = unzipSync(
			await readStream(
				createTenantExportZipStream(dependencies as never, "tenant-1"),
			),
		);
		expect(Object.keys(entries).sort()).toEqual(
			[
				"organizations.json",
				"positions.json",
				"recordings/recording-1/a.webm",
				"roles.json",
				"users.json",
				"works.json",
				"manuals.json",
				"manuals/manual-1/versions/1/edited.webm",
			].sort(),
		);
		const users = new TextDecoder().decode(entries["users.json"]);
		expect(users).not.toMatch(
			/password|sessionToken|twoFactorSecret|secret|token/,
		);
		expect(entries["recordings/recording-1/a.webm"]).toEqual(bodies.recording);
		expect(entries["manuals/manual-1/versions/1/edited.webm"]).toEqual(
			bodies.edited,
		);
	});
});
