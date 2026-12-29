import { Zip, ZipPassThrough } from "fflate";

type R2Object = { body: ReadableStream<Uint8Array> };
export type TenantExportDependencies = {
	userRepository: {
		listUsers(input: { tenantId: string }): Promise<unknown[]>;
	};
	organizationRepository: {
		listOrganizations(input: { tenantId: string }): Promise<unknown[]>;
	};
	positionRepository: {
		listPositions(input: { tenantId: string }): Promise<unknown[]>;
	};
	roleRepository: {
		listRoles(input: { tenantId: string }): Promise<unknown[]>;
	};
	workRepository: {
		listWorks(input: { tenantId: string }): Promise<unknown[]>;
	};
	manualRepository: {
		listManuals(input: { tenantId: string }): Promise<unknown[]>;
	};
	objectStore: {
		listTenantObjects(
			tenantId: string,
		): Promise<{ key: string; object: R2Object }[]>;
	};
};

const projectUsers = (users: unknown[]) =>
	users.map((value) => {
		const user = value as Record<string, unknown>;
		return {
			userId: user.userId,
			displayName: user.displayName,
			loginEmail: user.loginEmail,
			tenantId: user.tenantId,
			roleIds: user.roleIds,
			userOrganizationPositions: user.userOrganizationPositions,
			accountStatus: user.accountStatus,
		};
	});
const projectOrganizations = (organizations: unknown[]) =>
	organizations.map((value) => {
		const organization = value as Record<string, unknown>;
		return {
			organizationId: organization.organizationId,
			tenantId: organization.tenantId,
			organizationName: organization.organizationName,
		};
	});
const projectPositions = (positions: unknown[]) =>
	positions.map((value) => {
		const position = value as Record<string, unknown>;
		return {
			positionId: position.positionId,
			tenantId: position.tenantId,
			positionRank: position.positionRank,
			positionName: position.positionName,
		};
	});
const projectRoles = (roles: unknown[]) =>
	roles.map((value) => {
		const role = value as Record<string, unknown>;
		return {
			roleId: role.roleId,
			roleKind: role.roleKind,
			tenantId: role.tenantId,
			roleName: role.roleName,
			permissionCodes: role.permissionCodes,
		};
	});
const projectWorks = (works: unknown[]) =>
	works.map((value) => {
		const work = value as Record<string, unknown>;
		return {
			workId: work.workId,
			workAnalysisId: work.workAnalysisId,
			workName: work.workName,
			dailyOccurrenceCount: work.dailyOccurrenceCount,
			dailyTimeSpentSeconds: work.dailyTimeSpentSeconds,
		};
	});
const projectManuals = (manuals: unknown[]) =>
	manuals.map((value) => {
		const manual = value as Record<string, unknown>;
		const versions = Array.isArray(manual.versions) ? manual.versions : [];
		return {
			manualId: manual.manualId,
			workId: manual.workId,
			voiceReuseAllowed: manual.voiceReuseAllowed,
			versions: versions.map((versionValue) => {
				const version = versionValue as Record<string, unknown>;
				return {
					manualVersionNumber: version.manualVersionNumber,
					createdAt: version.createdAt,
					artifactKinds: version.artifactKinds,
					document: version.document,
				};
			}),
		};
	});

export const createTenantExportZipStream = (
	deps: TenantExportDependencies,
	tenantId: string,
): ReadableStream<Uint8Array> => {
	let controller: ReadableStreamDefaultController<Uint8Array>;
	const zip = new Zip((error, data) => {
		if (error) {
			controller.error(error);
			return;
		}
		controller.enqueue(data);
	});
	const stream = new ReadableStream<Uint8Array>({
		async start(streamController) {
			controller = streamController;
			try {
				const [users, organizations, positions, roles, works, manuals] =
					await Promise.all([
						deps.userRepository.listUsers({ tenantId }),
						deps.organizationRepository.listOrganizations({ tenantId }),
						deps.positionRepository.listPositions({ tenantId }),
						deps.roleRepository.listRoles({ tenantId }),
						deps.workRepository.listWorks({ tenantId }),
						deps.manualRepository.listManuals({ tenantId }),
					]);
				const jsonEntries: [string, unknown][] = [
					["users.json", projectUsers(users)],
					["organizations.json", projectOrganizations(organizations)],
					["positions.json", projectPositions(positions)],
					["roles.json", projectRoles(roles)],
					["works.json", projectWorks(works)],
					["manuals.json", projectManuals(manuals)],
				];
				for (const [name, value] of jsonEntries) {
					const entry = new ZipPassThrough(name);
					zip.add(entry);
					entry.push(new TextEncoder().encode(JSON.stringify(value)));
					entry.push(new Uint8Array(0), true);
				}
				const tenantObjects =
					await deps.objectStore.listTenantObjects(tenantId);
				for (const item of tenantObjects) {
					const entry = new ZipPassThrough(item.key);
					zip.add(entry);
					const reader = item.object.body.getReader();
					for (;;) {
						const chunk = await reader.read();
						if (chunk.done) break;
						entry.push(chunk.value);
					}
					entry.push(new Uint8Array(0), true);
				}
				zip.end();
				controller.close();
			} catch (error) {
				controller.error(error);
			}
		},
	});
	return stream;
};
