// Fictional company for the skill map sample data. Every person, name and value here is invented
// for a disposable local database; the sample login password is never used outside that database.
//
// The rows are recordings, analyses, works, occurrences, sharing sessions, manuals with versions,
// readings, questions and assessments. Candidates, medians and reference durations are not written
// anywhere: the server calculates them from these rows.
import { normalizeNameForMatch } from "../../../src/domain/skill/normalizeNameForMatch";

export const sampleCompanyName = "サンプル株式会社";
export const sampleTenantId = "tenant-sample";
export const sampleLoginPassword = "sample-login-password-0001";
export const sampleLoginEmailDomain = "example.invalid";
export const sampleR2Bucket = "mvp-vmg-v2-staging-recordings";
export const sampleSupervisorKey = "takahashi";
export const sampleWorkerKey = "hayashi";

export type SampleStatement = {
	query: string;
	values: (string | number | null)[];
};

export type SampleObject = {
	key: string;
	// Relative to the repository root, or raw text written as the object body.
	source: { file: string } | { text: string };
};

export type SampleLevel = 1 | 2 | 3 | 4;

// c: confirmed level, cd: confirmed date, n: recordings of the skill's work, m: median minutes,
// last: date of the newest recording, read: date the viewer-facing manual version was read (null: unread),
// shared: this person answered a skill sharing request (the sharer of the skill).
export type Cell = {
	c?: SampleLevel;
	cd?: string;
	n?: number;
	m?: number;
	last?: string;
	read?: string | null;
	shared?: boolean;
};

type Person = {
	key: string;
	name: string;
	organizationKey: "soumu" | "keiri";
	cells: Cell[];
};

// Index of each cell is the skill index in `skills` below.
// Corrections against the design sample, each because the server rule needs it:
// - tanaka/0 m 10 -> 12, ito/0 m 9 -> 12: the reference of 請求書の登録 is the median of the sharers' durations, 12 minutes.
// - sato/1 m 7 -> 9: the reference of 経費精算の確認 is 9 minutes, from its only sharer.
// - sato/2 and hayashi/2 are sharers of 勤怠の締め (m 25, two recordings each): the design had no sharer there, so no reference existed.
// - shimizu/3 m 5 -> 6: the reference of 備品の発注 is 6 minutes.
// - hayashi/4 m 20 -> 18 and shimizu/4 m 25 -> 18, shimizu/4 shared: the reference of 入金の消込 is 18 minutes from three or more sharer recordings.
export const people: Person[] = [
	{
		key: "sato",
		name: "佐藤 結衣",
		organizationKey: "soumu",
		cells: [
			{
				c: 3,
				cd: "2026/12/26",
				n: 6,
				m: 11,
				last: "2026/12/24",
				read: "2026/12/10",
			},
			{
				c: 4,
				cd: "2026/12/26",
				n: 5,
				m: 9,
				last: "2026/12/28",
				read: "2026/12/08",
				shared: true,
			},
			{ n: 2, m: 25, last: "2026/12/29", read: "2026/12/03", shared: true },
			{ read: "2026/12/15" },
			{
				c: 3,
				cd: "2026/12/28",
				n: 4,
				m: 16,
				last: "2026/12/27",
				read: "2026/12/20",
			},
			{ n: 1, m: 40, last: "2026/12/18", read: null },
		],
	},
	{
		key: "tanaka",
		name: "田中 真一",
		organizationKey: "soumu",
		cells: [
			{
				c: 4,
				cd: "2026/12/26",
				n: 9,
				m: 12,
				last: "2026/12/29",
				read: "2026/12/01",
				shared: true,
			},
			{ n: 3, m: 12, last: "2026/12/22", read: "2026/12/06" },
			{
				c: 3,
				cd: "2026/12/26",
				n: 5,
				m: 38,
				last: "2026/12/29",
				read: "2026/12/01",
			},
			{ n: 1, m: 5, last: "2026/12/16", read: "2026/12/02" },
			{ read: "2026/12/21" },
			{ n: 0 },
		],
	},
	{
		key: "suzuki",
		name: "鈴木 美咲",
		organizationKey: "soumu",
		cells: [
			{ n: 4, m: 26, last: "2026/12/25", read: "2026/12/10" },
			{
				c: 2,
				cd: "2026/12/20",
				n: 1,
				m: 15,
				last: "2026/12/12",
				read: "2026/12/04",
			},
			{ read: "2026/12/22" },
			{
				c: 3,
				cd: "2026/12/28",
				n: 3,
				m: 6,
				last: "2026/12/23",
				read: "2026/12/09",
			},
			{ n: 0 },
			{ n: 0 },
		],
	},
	{
		key: "hayashi",
		name: "林 翔太",
		organizationKey: "soumu",
		cells: [
			{ read: "2026/12/10" },
			{ read: null },
			{ n: 2, m: 25, last: "2026/12/28", read: "2026/12/03", shared: true },
			{ n: 4, m: 13, last: "2026/12/27", read: "2026/12/15" },
			{
				c: 2,
				cd: "2026/12/29",
				n: 2,
				m: 18,
				last: "2026/12/29",
				read: "2026/12/22",
				shared: true,
			},
			{ n: 1, m: 44, last: "2026/12/16", read: null },
		],
	},
	{
		key: "ito",
		name: "伊藤 さくら",
		organizationKey: "keiri",
		cells: [
			{
				c: 4,
				cd: "2026/12/27",
				n: 10,
				m: 12,
				last: "2026/12/29",
				read: "2026/12/02",
				shared: true,
			},
			{
				c: 3,
				cd: "2026/12/25",
				n: 6,
				m: 8,
				last: "2026/12/23",
				read: "2026/12/03",
			},
			{ n: 3, m: 49, last: "2026/12/26", read: "2026/12/05" },
			{ read: null },
			{
				c: 3,
				cd: "2026/12/27",
				n: 5,
				m: 17,
				last: "2026/12/26",
				read: "2026/12/18",
			},
			{ n: 2, m: 12, last: "2026/12/20", read: null },
		],
	},
	{
		key: "nakamura",
		name: "中村 葵",
		organizationKey: "keiri",
		cells: [
			{ n: 1, m: 14, last: "2026/12/19", read: "2026/12/04" },
			{ n: 5, m: 18, last: "2026/12/26", read: "2026/12/03" },
			{
				c: 2,
				cd: "2026/12/27",
				n: 2,
				m: 60,
				last: "2026/12/24",
				read: "2026/12/04",
			},
			{ read: "2026/12/12" },
			{ n: 7, m: 30, last: "2026/12/26", read: "2026/12/16" },
			{ n: 0 },
		],
	},
	{
		key: "shimizu",
		name: "清水 陽介",
		organizationKey: "keiri",
		cells: [
			{
				c: 3,
				cd: "2026/12/22",
				n: 3,
				m: 21,
				last: "2026/12/17",
				read: "2026/12/03",
			},
			{ read: "2026/12/05" },
			{ read: null },
			{
				c: 4,
				cd: "2026/12/27",
				n: 4,
				m: 6,
				last: "2026/12/28",
				read: "2026/12/09",
				shared: true,
			},
			{ n: 3, m: 18, last: "2026/12/23", read: "2026/12/11", shared: true },
			{ n: 0 },
		],
	},
	{
		key: "yamaguchi",
		name: "山口 七海",
		organizationKey: "keiri",
		cells: [
			{ n: 2, m: 13, last: "2026/12/20", read: "2026/12/03" },
			{ n: 3, m: 10, last: "2026/12/24", read: "2026/12/06" },
			{ n: 1, m: 70, last: "2026/12/29", read: "2026/12/04" },
			{ c: 1, cd: "2026/12/22", n: 0, read: "2026/12/12" },
			{ read: "2026/12/22" },
			{ n: 0 },
		],
	},
];

export const supervisor = {
	key: sampleSupervisorKey,
	name: "高橋 健太",
	organizationKey: "soumu" as const,
};

type Analysis = { key: "A" | "B" | "C"; analyzedAt: string };
export const analyses: Analysis[] = [
	{ key: "A", analyzedAt: "2026-12-28T00:00:00.000Z" },
	{ key: "B", analyzedAt: "2026-12-29T00:00:00.000Z" },
	{ key: "C", analyzedAt: "2026-12-30T00:00:00.000Z" },
];

type SampleWork = {
	workId: string;
	workName: string;
	analysisKey: Analysis["key"];
};

type ManualDefinition = {
	manualId: string;
	workId: string;
	versionCount: number;
	steps: { instruction: string; offsetSeconds: number }[];
	// Index of the person in `people` who recorded the scene, and the index of that person's recording.
	sceneOwnerIndex: number;
	sceneRecordingIndex: number;
};

type Skill = {
	key: string;
	name: string;
	baseMinutes: number;
	works: SampleWork[];
	manual: ManualDefinition | null;
};

export const skills: Skill[] = [
	{
		key: "invoice",
		name: "請求書の登録",
		baseMinutes: 12,
		works: [
			{
				workId: "work-sample-invoice-a",
				workName: "請求書を登録する",
				analysisKey: "A",
			},
			{
				workId: "work-sample-invoice-b",
				workName: "請求書の受領と登録",
				analysisKey: "B",
			},
		],
		manual: {
			manualId: "manual-sample-invoice",
			workId: "work-sample-invoice-a",
			versionCount: 3,
			steps: [
				{ instruction: "請求書を開く", offsetSeconds: 10 },
				{ instruction: "取引先を選ぶ", offsetSeconds: 70 },
				{ instruction: "金額と日付を入力", offsetSeconds: 130 },
				{ instruction: "内容を確かめて登録", offsetSeconds: 190 },
			],
			sceneOwnerIndex: 1,
			sceneRecordingIndex: 0,
		},
	},
	{
		key: "expense",
		name: "経費精算の確認",
		baseMinutes: 9,
		works: [
			{
				workId: "work-sample-expense",
				workName: "経費精算を確認する",
				analysisKey: "B",
			},
		],
		manual: {
			manualId: "manual-sample-expense",
			workId: "work-sample-expense",
			versionCount: 2,
			steps: [
				{ instruction: "経費精算の画面を開く", offsetSeconds: 10 },
				{ instruction: "立替の内容を入力", offsetSeconds: 70 },
				{ instruction: "立替の上限の確認", offsetSeconds: 130 },
				{ instruction: "領収書を添付", offsetSeconds: 190 },
				{ instruction: "領収書の保管", offsetSeconds: 250 },
			],
			sceneOwnerIndex: 0,
			sceneRecordingIndex: 0,
		},
	},
	{
		key: "attendance",
		name: "勤怠の締め",
		baseMinutes: 25,
		works: [
			{
				workId: "work-sample-attendance",
				workName: "勤怠を締める",
				analysisKey: "A",
			},
		],
		manual: {
			manualId: "manual-sample-attendance",
			workId: "work-sample-attendance",
			versionCount: 1,
			steps: [
				{ instruction: "勤怠の画面を開く", offsetSeconds: 10 },
				{ instruction: "締め日を選ぶ", offsetSeconds: 70 },
				{ instruction: "締めを実行する", offsetSeconds: 130 },
			],
			sceneOwnerIndex: 0,
			sceneRecordingIndex: 0,
		},
	},
	{
		key: "supply",
		name: "備品の発注",
		baseMinutes: 6,
		works: [
			{
				workId: "work-sample-supply",
				workName: "備品を発注する",
				analysisKey: "C",
			},
		],
		manual: {
			manualId: "manual-sample-supply",
			workId: "work-sample-supply",
			versionCount: 2,
			steps: [
				{ instruction: "備品の発注画面を開く", offsetSeconds: 10 },
				{ instruction: "数量を入力", offsetSeconds: 70 },
				{ instruction: "発注を確定する", offsetSeconds: 130 },
			],
			sceneOwnerIndex: 6,
			sceneRecordingIndex: 0,
		},
	},
	{
		key: "payment",
		name: "入金の消込",
		baseMinutes: 18,
		works: [
			{
				workId: "work-sample-payment",
				workName: "入金を消し込む",
				analysisKey: "C",
			},
		],
		manual: {
			manualId: "manual-sample-payment",
			workId: "work-sample-payment",
			versionCount: 1,
			steps: [
				{ instruction: "入金一覧を開く", offsetSeconds: 10 },
				{ instruction: "取引と請求を選ぶ", offsetSeconds: 70 },
				{ instruction: "消込を確定する", offsetSeconds: 130 },
			],
			sceneOwnerIndex: 3,
			sceneRecordingIndex: 0,
		},
	},
	{
		key: "contract",
		name: "契約書の保管",
		baseMinutes: 10,
		works: [
			{
				workId: "work-sample-contract",
				workName: "契約書を保管する",
				analysisKey: "B",
			},
		],
		manual: null,
	},
];

// Recording i of a person with median m and n recordings lasts m + 2i - (n - 1) minutes, so the
// median is m and the shortest is the first. Sorted ascending, so index 0 is the shortest.
export const recordingMinutes = (
	recordingCount: number,
	medianMinutes: number,
): number[] =>
	Array.from(
		{ length: recordingCount },
		(_, index) => medianMinutes + 2 * index - (recordingCount - 1),
	);

const recordingId = (
	skillIndex: number,
	personIndex: number,
	recordingIndex: number,
): string => `recording-sample-${skillIndex}-${personIndex}-${recordingIndex}`;

export const userId = (key: string): string => `user-sample-${key}`;
export const skillId = (key: string): string => `skill-sample-${key}`;
export const manualQuestionIdFor = (index: number): string =>
	`manual-question-sample-${index}`;

const dateAt = (date: string, dayOffset: number, hour: string): string => {
	const [year, month, day] = date.split("/").map(Number);
	const shifted = new Date(Date.UTC(year, month - 1, day - dayOffset));
	const pad = (value: number) => String(value).padStart(2, "0");
	return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}T${hour}.000Z`;
};

type RecordingRow = {
	recordingId: string;
	recorderKey: string;
	startedAt: string;
	durationSeconds: number;
	workId: string;
	analysisKey: Analysis["key"];
	skillIndex: number;
	personIndex: number;
	recordingIndex: number;
};

export const recordingRows = (): RecordingRow[] => {
	const rows: RecordingRow[] = [];
	skills.forEach((skill, skillIndex) => {
		people.forEach((person, personIndex) => {
			const cell = person.cells[skillIndex];
			if (cell?.n === undefined || cell.n === 0 || cell.m === undefined) return;
			const minutes = recordingMinutes(cell.n, cell.m);
			minutes.forEach((durationMinutes, recordingIndex) => {
				// Each recording goes to the skill's work of its analysis; the invoice skill splits its
				// recordings between its two works, the others have one work.
				const work = skill.works[recordingIndex % skill.works.length];
				const lastDate = cell.last ?? "2026/12/30";
				rows.push({
					recordingId: recordingId(skillIndex, personIndex, recordingIndex),
					recorderKey: person.key,
					startedAt: dateAt(lastDate, recordingIndex, "01:00:00"),
					durationSeconds: durationMinutes * 60,
					workId: work.workId,
					analysisKey: work.analysisKey,
					skillIndex,
					personIndex,
					recordingIndex,
				});
			});
		});
	});
	return rows;
};

const stmt = (
	query: string,
	values: (string | number | null)[],
): SampleStatement => ({
	query,
	values,
});

const sampleOrganizationIds = {
	soumu: "org-sample-soumu",
	keiri: "org-sample-keiri",
};
const positionIds = { kacho: "pos-sample-kacho", ippan: "pos-sample-ippan" };

export const sampleRoleIds = {
	admin: "role-sample-admin",
	crossOrganization: "role-sample-cross-organization",
	hr: "role-sample-hr",
};

// Builds every statement of the sample company with bound values, in insertion order.
export const buildSkillMapSampleStatements = (
	passwordHash: string,
): SampleStatement[] => {
	const statements: SampleStatement[] = [];
	const add = (query: string, values: (string | number | null)[]) =>
		statements.push(stmt(query, values));
	const createdAt = "2026-12-15T00:00:00.000Z";

	add("INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)", [
		sampleTenantId,
		sampleCompanyName,
	]);
	add(
		"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
		[sampleOrganizationIds.soumu, sampleTenantId, "総務部"],
	);
	add(
		"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
		[sampleOrganizationIds.keiri, sampleTenantId, "経理部"],
	);
	add(
		"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?)",
		[positionIds.kacho, sampleTenantId, 2, "課長"],
	);
	add(
		"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?)",
		[positionIds.ippan, sampleTenantId, 1, "一般"],
	);

	const roles: { id: string; kind: string; name: string; codes: string[] }[] = [
		{
			id: sampleRoleIds.admin,
			kind: "tenantAdministrator",
			name: "管理者",
			codes: [
				"shareKnowledge",
				"registerUser",
				"manageProficiency",
				"exportProficiency",
			],
		},
		{
			id: sampleRoleIds.crossOrganization,
			kind: "tenantDefined",
			name: "全社の上司",
			codes: [
				"viewAcrossOrganizations",
				"manageProficiency",
				"exportProficiency",
			],
		},
		{
			id: sampleRoleIds.hr,
			kind: "tenantDefined",
			name: "人事の担当",
			codes: ["exportProficiency"],
		},
	];
	for (const role of roles) {
		add(
			"INSERT INTO roles (role_id, tenant_id, role_kind, role_name, permission_codes) VALUES (?, ?, ?, ?, ?)",
			[
				role.id,
				sampleTenantId,
				role.kind,
				role.name,
				JSON.stringify(role.codes),
			],
		);
		for (const code of role.codes)
			add(
				"INSERT INTO role_permissions (role_id, permission_code) VALUES (?, ?)",
				[role.id, code],
			);
	}

	const everyone = [
		{
			key: supervisor.key,
			name: supervisor.name,
			organizationKey: supervisor.organizationKey,
			position: "kacho" as const,
		},
		...people.map((person) => ({
			key: person.key,
			name: person.name,
			organizationKey: person.organizationKey,
			position: "ippan" as const,
		})),
	];
	for (const person of everyone) {
		const id = userId(person.key);
		add(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
			[
				id,
				sampleTenantId,
				person.name,
				`${person.key}@${sampleLoginEmailDomain}`,
				passwordHash,
				"active",
			],
		);
		add(
			"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
			[id, sampleOrganizationIds[person.organizationKey]],
		);
		add(
			"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
			[
				id,
				sampleOrganizationIds[person.organizationKey],
				positionIds[person.position],
			],
		);
	}
	add("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)", [
		userId(supervisor.key),
		sampleRoleIds.admin,
	]);
	add("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)", [
		userId(supervisor.key),
		sampleRoleIds.crossOrganization,
	]);

	for (const analysis of analyses)
		add(
			"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES (?, ?, ?, ?)",
			[
				`work-analysis-sample-${analysis.key.toLowerCase()}`,
				sampleTenantId,
				analysis.analyzedAt,
				3,
			],
		);

	const recordings = recordingRows();
	const works = skills.flatMap((skill) => skill.works);
	const workOccurrenceCount = new Map<string, number>();
	const workSeconds = new Map<string, number>();
	const workWorkerCount = new Map<
		string,
		Map<string, { count: number; seconds: number }>
	>();
	for (const row of recordings) {
		workOccurrenceCount.set(
			row.workId,
			(workOccurrenceCount.get(row.workId) ?? 0) + 1,
		);
		workSeconds.set(
			row.workId,
			(workSeconds.get(row.workId) ?? 0) + row.durationSeconds,
		);
		const byWorker = workWorkerCount.get(row.workId) ?? new Map();
		const worker = byWorker.get(row.recorderKey) ?? { count: 0, seconds: 0 };
		worker.count += 1;
		worker.seconds += row.durationSeconds;
		byWorker.set(row.recorderKey, worker);
		workWorkerCount.set(row.workId, byWorker);
	}
	for (const work of works) {
		const analysis = analyses.find((item) => item.key === work.analysisKey);
		add(
			"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
			[
				work.workId,
				`work-analysis-sample-${analysis?.key.toLowerCase()}`,
				work.workName,
				(workOccurrenceCount.get(work.workId) ?? 0) / 3,
				(workSeconds.get(work.workId) ?? 0) / 3,
			],
		);
	}
	for (const work of works) {
		const byWorker = workWorkerCount.get(work.workId) ?? new Map();
		const total = workOccurrenceCount.get(work.workId) ?? 0;
		for (const [workerKey, worker] of byWorker)
			add(
				"INSERT INTO work_user_statistics (work_id, worker_user_id, daily_occurrence_count, daily_time_spent_seconds, working_time_share_percent) VALUES (?, ?, ?, ?, ?)",
				[
					work.workId,
					userId(workerKey),
					worker.count / 3,
					worker.seconds / 3,
					(worker.count * 100) / total,
				],
			);
	}

	for (const row of recordings) {
		const stoppedAt = new Date(
			Date.parse(row.startedAt) + row.durationSeconds * 1000,
		).toISOString();
		add(
			"INSERT INTO recordings (recording_id, recorder_user_id, started_at, stopped_at, recording_status) VALUES (?, ?, ?, ?, ?)",
			[
				row.recordingId,
				userId(row.recorderKey),
				row.startedAt,
				stoppedAt,
				"saved",
			],
		);
		add(
			"INSERT INTO recording_segments (recording_id, segment_sequence_number, segment_byte_size, received_at, duration_seconds) VALUES (?, ?, ?, ?, ?)",
			[row.recordingId, 1, 20669, stoppedAt, row.durationSeconds],
		);
		add(
			"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?)",
			[
				row.workId,
				row.recordingId,
				userId(row.recorderKey),
				0,
				row.durationSeconds,
			],
		);
	}

	skills.forEach((skill, skillIndex) => {
		const id = skillId(skill.key);
		add(
			"INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
			[
				id,
				sampleTenantId,
				normalizeNameForMatch(skill.name),
				skill.name,
				userId(supervisor.key),
				createdAt,
			],
		);
		for (const work of skill.works)
			add(
				"INSERT INTO skill_works (skill_id, tenant_id, work_id, link_status) VALUES (?, ?, ?, ?)",
				[id, sampleTenantId, work.workId, "linked"],
			);

		people.forEach((person) => {
			const cell = person.cells[skillIndex];
			if (cell?.c !== undefined && cell.cd !== undefined)
				add(
					"INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
					[
						`skill-assessment-sample-${skill.key}-${person.key}`,
						sampleTenantId,
						id,
						userId(person.key),
						userId(supervisor.key),
						"supervisorConfirmation",
						cell.c,
						"",
						dateAt(cell.cd, 0, "03:00:00"),
					],
				);
		});
	});

	// The sharers of each skill answered a skill sharing request through a work sharing session that ended.
	skills.forEach((skill, skillIndex) => {
		people.forEach((person) => {
			const cell = person.cells[skillIndex];
			if (!cell?.shared) return;
			const sharingIndex = `${skill.key}-${person.key}`;
			const workId = skill.works[0].workId;
			add(
				"INSERT INTO work_sharing_requests (work_sharing_request_id, recipient_user_id, work_id, delivered_at, estimated_required_minutes, request_status) VALUES (?, ?, ?, ?, ?, ?)",
				[
					`work-sharing-request-sample-${sharingIndex}`,
					userId(person.key),
					workId,
					dateAt("2026/12/10", 0, "02:00:00"),
					30,
					"shared",
				],
			);
			add(
				"INSERT INTO work_sharing_sessions (work_sharing_session_id, work_sharing_request_id, sharing_mode, sharing_method, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?)",
				[
					`work-sharing-session-sample-${sharingIndex}`,
					`work-sharing-request-sample-${sharingIndex}`,
					"voice",
					"newScreenShare",
					dateAt("2026/12/10", 0, "03:00:00"),
					dateAt("2026/12/10", 0, "04:00:00"),
				],
			);
			add(
				"INSERT INTO skill_sharing_requests (skill_sharing_request_id, tenant_id, skill_id, requester_user_id, recipient_user_id, requested_at, work_sharing_request_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
				[
					`skill-sharing-request-sample-${sharingIndex}`,
					sampleTenantId,
					skillId(skill.key),
					userId(supervisor.key),
					userId(person.key),
					dateAt("2026/12/09", 0, "02:00:00"),
					`work-sharing-request-sample-${sharingIndex}`,
				],
			);
		});
	});

	// One work sharing request still unanswered, so the requests screen of the supervisor shows a request.
	// Its work must be one the works list names (analyzed works only), otherwise the screen shows the raw work id.
	add(
		"INSERT INTO work_sharing_requests (work_sharing_request_id, recipient_user_id, work_id, delivered_at, estimated_required_minutes, request_status) VALUES (?, ?, ?, ?, ?, ?)",
		[
			"work-sharing-request-sample-pending-takahashi",
			userId(supervisor.key),
			"work-sample-supply",
			dateAt("2026/12/29", 0, "02:00:00"),
			30,
			"unanswered",
		],
	);

	// Self report of 林 翔太 for 入金の消込, the same level as the design shows.
	add(
		"INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		[
			"skill-assessment-sample-payment-hayashi-self",
			sampleTenantId,
			skillId("payment"),
			userId(sampleWorkerKey),
			userId(sampleWorkerKey),
			"selfReport",
			3,
			"",
			dateAt("2026/12/28", 0, "03:00:00"),
		],
	);

	for (const skill of skills) {
		if (skill.manual === null) continue;
		const manual = skill.manual;
		add(
			"INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES (?, ?, ?)",
			[manual.manualId, manual.workId, 0],
		);
		for (let version = 1; version <= manual.versionCount; version += 1)
			add(
				"INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES (?, ?, ?, ?)",
				[
					manual.manualId,
					version,
					dateAt("2026/12/01", manual.versionCount - version, "00:00:00"),
					'["document"]',
				],
			);
	}

	// Readings of the current version, one per person who read it. The version rows exist above.
	for (const [skillIndex, skill] of skills.entries()) {
		if (skill.manual === null) continue;
		for (const person of people) {
			const cell = person.cells[skillIndex];
			if (!cell?.read) continue;
			add(
				"INSERT INTO manual_readings (tenant_id, manual_id, manual_version_number, reader_user_id, completed_at) VALUES (?, ?, ?, ?, ?)",
				[
					sampleTenantId,
					skill.manual.manualId,
					skill.manual.versionCount,
					userId(person.key),
					dateAt(cell.read, 0, "03:00:00"),
				],
			);
		}
	}

	const questions: {
		skillKey: string;
		stepNumber: number;
		askedBy: string;
		askedAt: string;
		text: string;
		answeredBy: string | null;
		answer: string | null;
		answeredAt: string | null;
	}[] = [
		{
			skillKey: "invoice",
			stepNumber: 2,
			askedBy: "hayashi",
			askedAt: "2026/12/14",
			text: "取引先が複数ある場合は、どれを選べばよいでしょうか。",
			answeredBy: "tanaka",
			answer: "請求書の宛名と一致する取引先を選んでください。",
			answeredAt: "2026/12/15",
		},
		{
			skillKey: "invoice",
			stepNumber: 1,
			askedBy: "sato",
			askedAt: "2026/12/11",
			text: "請求書の一覧はどこから開けばよいでしょうか。",
			answeredBy: "tanaka",
			answer: "業務メニューの「請求書」を選んでください。",
			answeredAt: "2026/12/12",
		},
		{
			skillKey: "invoice",
			stepNumber: 3,
			askedBy: "nakamura",
			askedAt: "2026/12/28",
			text: "金額の欄には税込と税抜のどちらを入れますか。",
			answeredBy: null,
			answer: null,
			answeredAt: null,
		},
		{
			skillKey: "expense",
			stepNumber: 3,
			askedBy: "hayashi",
			askedAt: "2026/12/14",
			text: "立替の上限を超えたときは、どこに申請すればよいでしょうか。",
			answeredBy: null,
			answer: null,
			answeredAt: null,
		},
		{
			skillKey: "expense",
			stepNumber: 5,
			askedBy: "nakamura",
			askedAt: "2026/12/19",
			text: "領収書をなくした場合は、どのように扱えばよいでしょうか。",
			answeredBy: null,
			answer: null,
			answeredAt: null,
		},
	];
	questions.forEach((question, index) => {
		const skill = skills.find((item) => item.key === question.skillKey);
		const manual = skill?.manual;
		if (!manual) return;
		add(
			"INSERT INTO manual_questions (manual_question_id, tenant_id, manual_id, manual_version_number, step_number, asked_by_user_id, question_text, asked_at, answered_by_user_id, answer_text, answered_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			[
				manualQuestionIdFor(index + 1),
				sampleTenantId,
				manual.manualId,
				manual.versionCount,
				question.stepNumber,
				userId(question.askedBy),
				question.text,
				dateAt(question.askedAt, 0, "03:00:00"),
				question.answeredBy === null ? null : userId(question.answeredBy),
				question.answer,
				question.answeredAt === null
					? null
					: dateAt(question.answeredAt, 0, "03:00:00"),
			],
		);
	});

	return statements;
};

const sqlLiteral = (value: string | number | null): string => {
	if (value === null) return "NULL";
	if (typeof value === "number") return String(value);
	return `'${value.replaceAll("'", "''")}'`;
};

// The same statements as SQL text in chunks, each chunk one multi-statement exec for a local D1.
// Consecutive inserts into one table become one multi-row INSERT, so the seed costs a few
// round trips; the row order and the foreign-key order are unchanged.
export const buildSkillMapSampleSqlChunks = (
	passwordHash: string,
	chunkSize = 40,
	rowsPerInsert = 100,
): string[] => {
	const literalStatements = buildSkillMapSampleStatements(passwordHash).map(
		(statement) => {
			let valueIndex = 0;
			return statement.query.replaceAll("?", () =>
				sqlLiteral(statement.values[valueIndex++] ?? null),
			);
		},
	);
	// Rows of one table are grouped in the order each table first appears. A child table first
	// appears after its parent table in the statement list, so the parents are inserted first.
	const groups = new Map<string, string[]>();
	for (const literal of literalStatements) {
		const valuesAt = literal.indexOf(" VALUES ");
		const head = valuesAt < 0 ? literal : literal.slice(0, valuesAt);
		const rows = groups.get(head) ?? [];
		if (valuesAt >= 0) rows.push(literal.slice(valuesAt + " VALUES ".length));
		groups.set(head, rows);
	}
	const lines: string[] = [];
	for (const [head, rows] of groups) {
		if (rows.length === 0) {
			lines.push(`${head};`);
			continue;
		}
		for (let start = 0; start < rows.length; start += rowsPerInsert)
			lines.push(
				`${head} VALUES ${rows.slice(start, start + rowsPerInsert).join(", ")};`,
			);
	}
	const chunks: string[] = [];
	for (let start = 0; start < lines.length; start += chunkSize)
		chunks.push(lines.slice(start, start + chunkSize).join("\n"));
	return chunks;
};

// Objects for the R2 bucket: the manual documents, the four drawn frames of the invoice manual, and
// one recording video per recording. The frames are the rendered screens of manuals.html.
export const buildSkillMapSampleObjects = (): SampleObject[] => {
	const objects: SampleObject[] = [];
	for (const skill of skills) {
		if (skill.manual === null) continue;
		const manual = skill.manual;
		const sceneSkillIndex = skills.indexOf(skill);
		const sceneRecordingId = recordingId(
			sceneSkillIndex,
			manual.sceneOwnerIndex,
			manual.sceneRecordingIndex,
		);
		for (let version = 1; version <= manual.versionCount; version += 1) {
			const document = {
				manualId: manual.manualId,
				manualVersionNumber: version,
				prerequisites: ["業務システムにログインする"],
				completionCriteria: "手順をすべて完了する",
				steps: manual.steps.map((step, index) => ({
					stepNumber: index + 1,
					instruction: step.instruction,
					sceneRecordingId,
					sceneRecordingOffsetSeconds: step.offsetSeconds,
					sceneImageUrl: null,
				})),
			};
			objects.push({
				key: `manuals/${manual.manualId}/versions/${version}/document.json`,
				source: { text: JSON.stringify(document) },
			});
		}
	}
	const invoiceManual = skills[0].manual;
	if (invoiceManual) {
		const sceneRecordingId = recordingId(
			0,
			invoiceManual.sceneOwnerIndex,
			invoiceManual.sceneRecordingIndex,
		);
		for (const step of invoiceManual.steps)
			objects.push({
				key: `recordings/${sceneRecordingId}/frames/${String(step.offsetSeconds).padStart(6, "0")}.jpg`,
				source: {
					file: `scripts/e2e/skill-map-sample/manual-frames/${String(step.offsetSeconds).padStart(6, "0")}.jpg`,
				},
			});
	}
	for (const row of recordingRows())
		objects.push({
			key: `recordings/${row.recordingId}/000001.webm`,
			source: { file: "src/e2e/source-recording.webm" },
		});
	return objects;
};
