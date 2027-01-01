import type { Position } from "../../domain/position/Position";
import type { Role } from "../../domain/role/Role";
import type { TenantId, UserId, WorkNoteId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import {
	type CountOperationResult,
	nextUsageAvailableAt,
} from "../../domain/usage/UsageCount";
import type {
	RecordingRepository,
	UserDirectory,
} from "../../domain/usecase/ports";
import { recordingList } from "../../domain/usecase/recording-list";
import type { User } from "../../domain/user/User";
import {
	createUserRegisteredWork,
	selectVisibleUserRegisteredWorks,
	type UserRegisteredWork,
} from "../../domain/work/UserRegisteredWork";
import type { UserRegisteredWorkRepository } from "../../domain/work/UserRegisteredWorkRepository";
import {
	canWriteWorkNote,
	createWorkNote,
	selectVisibleWorkNotes,
	type WorkNote,
	type WorkNoteInputKind,
} from "../../domain/work/WorkNote";
import type { WorkNoteRepository } from "../../domain/work/WorkNoteRepository";
import type { WorkOrigin } from "../../domain/work/WorkOrigin";
import { filterWorkOccurrencesForViewer } from "../../domain/workAnalysis/filterWorkOccurrencesForViewer";
import type { WorkListRepository } from "../workList/workListPorts";
import type {
	UserRegisteredWorkWriter,
	WorkNoteTranscriber,
} from "./workNotePorts";

export type WorkManualLink = {
	workId: string;
	manualId: string | null;
	manualDraftId: string | null;
};

export type WorkNoteUseCaseDependencies = {
	workManualLinkReader?: {
		listWorkManualLinks(input: {
			tenantId: TenantId;
			workIds: string[];
		}): Promise<WorkManualLink[]>;
	};
	workNoteRepository: WorkNoteRepository;
	userRegisteredWorkRepository: UserRegisteredWorkRepository;
	userRegisteredWorkWriter: UserRegisteredWorkWriter;
	workListRepository: WorkListRepository;
	recordingRepository: RecordingRepository;
	userDirectory: UserDirectory;
	featureFlags?: ReadonlySet<string>;
	newId: () => string;
	now: () => UtcIso8601;
};

export type VisibleWork = {
	workId: string;
	workName: string;
	workOrigin: WorkOrigin;
};

export type WorkNoteWithNames = WorkNote & {
	workName: string;
	authorDisplayName: string;
};

type ViewerContext = {
	tenantId: TenantId;
	users: User[];
	usersById: ReadonlyMap<UserId, User>;
	positions: Position[];
	roles: Role[];
};

const loadViewerContext = async (
	dependencies: WorkNoteUseCaseDependencies,
	viewer: User,
): Promise<ViewerContext> => {
	const [users, positions, tenantRoles, superUserRoles] = await Promise.all([
		dependencies.userDirectory.listUsersByTenantId(viewer.tenantId),
		dependencies.userDirectory.listPositionsByTenantId(viewer.tenantId),
		dependencies.userDirectory.listRolesByTenantId(viewer.tenantId),
		dependencies.userDirectory.listSuperUserRoles(),
	]);
	return {
		tenantId: viewer.tenantId,
		users,
		usersById: new Map(users.map((user) => [user.userId, user])),
		positions,
		roles: [...tenantRoles, ...superUserRoles],
	};
};

const listVisibleWorks = async (
	dependencies: WorkNoteUseCaseDependencies,
	viewer: User,
	context: ViewerContext,
): Promise<VisibleWork[]> => {
	const registeredWorks =
		await dependencies.userRegisteredWorkRepository.listUserRegisteredWorksByTenant(
			{ tenantId: context.tenantId },
		);
	const visibleRegisteredWorks: UserRegisteredWork[] =
		selectVisibleUserRegisteredWorks({
			viewer,
			works: registeredWorks,
			usersById: context.usersById,
			positions: context.positions,
			roles: context.roles,
		});
	const snapshot = await dependencies.workListRepository.readLatestWorkAnalysis(
		context.tenantId,
	);
	const recordingWorks: VisibleWork[] = [];
	if (snapshot !== null) {
		const visibleRecordings = await recordingList(
			{
				recordingRepository: dependencies.recordingRepository,
				userDirectory: dependencies.userDirectory,
			},
			viewer,
			dependencies.featureFlags,
		);
		const visibleOccurrences = filterWorkOccurrencesForViewer({
			occurrences: snapshot.occurrences,
			visibleRecordingIds: visibleRecordings.map(
				(recording) => recording.recordingId,
			),
		});
		const visibleWorkIds = new Set(
			visibleOccurrences.map((occurrence) => occurrence.workId),
		);
		for (const work of snapshot.works)
			if (visibleWorkIds.has(work.workId))
				recordingWorks.push({
					workId: work.workId,
					workName: work.workName,
					workOrigin: "recordingAnalysis",
				});
	}
	return [
		...recordingWorks,
		...visibleRegisteredWorks.map((work) => ({
			workId: work.workId,
			workName: work.workName,
			workOrigin: work.workOrigin,
		})),
	];
};

const visibleNotesOf = (
	viewer: User,
	context: ViewerContext,
	workNotes: WorkNote[],
): WorkNote[] =>
	selectVisibleWorkNotes({
		viewer,
		workNotes,
		usersById: context.usersById,
		positions: context.positions,
		roles: context.roles,
	});

export type ListWorkNoteWorksResult =
	| { status: "forbidden" }
	| {
			status: "ok";
			works: Array<
				VisibleWork & {
					workNoteCount: number;
					manualId: string | null;
					manualDraftId: string | null;
				}
			>;
	  };

export const listWorkNoteWorks =
	(dependencies: WorkNoteUseCaseDependencies) =>
	async (viewer: User): Promise<ListWorkNoteWorksResult> => {
		if (viewer.accountStatus !== "active") return { status: "forbidden" };
		const context = await loadViewerContext(dependencies, viewer);
		const works = await listVisibleWorks(dependencies, viewer, context);
		const allNotes =
			await dependencies.workNoteRepository.listWorkNotesByTenant({
				tenantId: context.tenantId,
			});
		const noteCountByWorkId = new Map<string, number>();
		for (const note of visibleNotesOf(viewer, context, allNotes))
			noteCountByWorkId.set(
				note.workId,
				(noteCountByWorkId.get(note.workId) ?? 0) + 1,
			);
		const links =
			(await dependencies.workManualLinkReader?.listWorkManualLinks({
				tenantId: context.tenantId,
				workIds: works.map((work) => work.workId),
			})) ?? [];
		const linkByWorkId = new Map(links.map((link) => [link.workId, link]));
		return {
			status: "ok",
			works: works.map((work) => ({
				...work,
				workNoteCount: noteCountByWorkId.get(work.workId) ?? 0,
				manualId: linkByWorkId.get(work.workId)?.manualId ?? null,
				manualDraftId: linkByWorkId.get(work.workId)?.manualDraftId ?? null,
			})),
		};
	};

export type ListWorkNotesResult =
	| { status: "forbidden" }
	| { status: "workNotFound" }
	| { status: "ok"; workNotes: WorkNoteWithNames[] };

export const listWorkNotes =
	(dependencies: WorkNoteUseCaseDependencies) =>
	async (viewer: User, workId: string): Promise<ListWorkNotesResult> => {
		if (viewer.accountStatus !== "active") return { status: "forbidden" };
		const context = await loadViewerContext(dependencies, viewer);
		const works = await listVisibleWorks(dependencies, viewer, context);
		const work = works.find((candidate) => candidate.workId === workId);
		if (work === undefined) return { status: "workNotFound" };
		const notes = await dependencies.workNoteRepository.listWorkNotesByWork({
			tenantId: context.tenantId,
			workId,
		});
		return {
			status: "ok",
			workNotes: visibleNotesOf(viewer, context, notes).map((note) => ({
				...note,
				workName: work.workName,
				authorDisplayName:
					context.usersById.get(note.authorUserId)?.displayName ?? "",
			})),
		};
	};

export type WorkNoteTarget = { workId: string } | { newWorkName: string };

export type CreateWorkNoteResult =
	| { status: "forbidden" }
	| { status: "workNotFound" }
	| {
			status: "invalid";
			reason: "emptyNoteText" | "noteTextTooLong" | "emptyWorkName";
	  }
	| { status: "created"; workNote: WorkNoteWithNames };

export const createWorkNoteForViewer =
	(dependencies: WorkNoteUseCaseDependencies) =>
	async (
		viewer: User,
		input: {
			target: WorkNoteTarget;
			inputKind: WorkNoteInputKind;
			noteText: string;
		},
	): Promise<CreateWorkNoteResult> => {
		const context = await loadViewerContext(dependencies, viewer);
		if (!canWriteWorkNote({ user: viewer, roles: context.roles }))
			return { status: "forbidden" };

		let workId: string;
		let workName: string;
		let newRegisteredWork: UserRegisteredWork | null = null;
		if ("workId" in input.target) {
			const targetWorkId = input.target.workId;
			const works = await listVisibleWorks(dependencies, viewer, context);
			const work = works.find((candidate) => candidate.workId === targetWorkId);
			if (work === undefined) return { status: "workNotFound" };
			workId = work.workId;
			workName = work.workName;
		} else {
			workId = dependencies.newId();
			const registration = createUserRegisteredWork({
				workId,
				tenantId: context.tenantId,
				workName: input.target.newWorkName,
				registeredByUserId: viewer.userId,
			});
			if (registration.status === "error")
				return { status: "invalid", reason: registration.reason };
			newRegisteredWork = registration.work;
			workName = registration.work.workName;
		}

		const noteCreation = createWorkNote({
			workNoteId: dependencies.newId() as WorkNoteId,
			workId,
			tenantId: context.tenantId,
			authorUserId: viewer.userId,
			inputKind: input.inputKind,
			noteText: input.noteText,
			createdAt: dependencies.now(),
		});
		if (noteCreation.status === "error")
			return { status: "invalid", reason: noteCreation.reason };

		if (newRegisteredWork !== null)
			await dependencies.userRegisteredWorkWriter.saveUserRegisteredWork({
				work: newRegisteredWork,
				registeredAt: dependencies.now(),
			});
		await dependencies.workNoteRepository.saveWorkNote({
			tenantId: context.tenantId,
			workNote: noteCreation.workNote,
		});
		return {
			status: "created",
			workNote: {
				...noteCreation.workNote,
				workName,
				authorDisplayName: viewer.displayName,
			},
		};
	};

export type AudioReadResult =
	| { status: "ok"; audioBytes: Uint8Array; audioMimeType: string }
	| { status: "unsupportedMediaType" | "tooLarge" | "empty" };

export type TranscribeWorkNoteResult =
	| { status: "forbidden" }
	| { status: "unsupportedMediaType" }
	| { status: "tooLarge" }
	| { status: "empty" }
	| { status: "limitReached"; availableAt: UtcIso8601 }
	| { status: "transcribed"; transcriptText: string };

export const transcribeWorkNoteAudioForViewer =
	(dependencies: {
		userDirectory: UserDirectory;
		transcriber: WorkNoteTranscriber;
		consumeDailyOperation: (input: {
			userId: UserId;
			operation: "transcribeWorkNote";
			occurredAt: UtcIso8601;
		}) => Promise<CountOperationResult>;
		now: () => UtcIso8601;
	}) =>
	async (
		viewer: User,
		readAudio: () => Promise<AudioReadResult>,
	): Promise<TranscribeWorkNoteResult> => {
		const [tenantRoles, superUserRoles] = await Promise.all([
			dependencies.userDirectory.listRolesByTenantId(viewer.tenantId),
			dependencies.userDirectory.listSuperUserRoles(),
		]);
		if (
			!canWriteWorkNote({
				user: viewer,
				roles: [...tenantRoles, ...superUserRoles],
			})
		)
			return { status: "forbidden" };

		const audio = await readAudio();
		if (audio.status !== "ok") return { status: audio.status };

		const occurredAt = dependencies.now();
		const counted = await dependencies.consumeDailyOperation({
			userId: viewer.userId,
			operation: "transcribeWorkNote",
			occurredAt,
		});
		if (counted.status === "limitReached")
			return {
				status: "limitReached",
				availableAt: nextUsageAvailableAt(occurredAt),
			};

		const transcriptText =
			await dependencies.transcriber.transcribeWorkNoteAudio({
				audioBytes: audio.audioBytes,
				audioMimeType: audio.audioMimeType,
			});
		return { status: "transcribed", transcriptText };
	};
