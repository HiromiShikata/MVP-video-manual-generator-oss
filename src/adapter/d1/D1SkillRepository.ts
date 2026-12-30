import type { SkillId, TenantId, UserId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import { normalizeNameForMatch } from "../../domain/skill/normalizeNameForMatch";
import type { Skill, SkillWork } from "../../domain/skill/Skill";
import type { SkillRepository } from "../../domain/skill/SkillRepository";
import type { D1SkillDatabase } from "./D1SkillDatabase";

type SkillRow = {
	skill_id: string;
	tenant_id: string;
	skill_name: string;
	created_by_user_id: string;
	created_at: string;
};

type SkillWorkRow = {
	skill_id: string;
	work_id: string;
	link_status: SkillWork["linkStatus"];
};

const mapSkill = (row: SkillRow): Skill => ({
	skillId: row.skill_id as SkillId,
	tenantId: row.tenant_id as TenantId,
	skillName: row.skill_name,
	createdByUserId: row.created_by_user_id as UserId,
	createdAt: row.created_at as UtcIso8601,
});

const mapSkillWork = (row: SkillWorkRow): SkillWork => ({
	skillId: row.skill_id as SkillId,
	workId: row.work_id,
	linkStatus: row.link_status,
});

export class D1SkillRepository implements SkillRepository {
	constructor(private readonly database: D1SkillDatabase) {}

	async saveSkillWithWorks(input: {
		tenantId: TenantId;
		skill: Skill;
		skillWorks: SkillWork[];
	}): Promise<void> {
		const { tenantId, skill, skillWorks } = input;
		await this.database.batch([
			this.database
				.prepare(
					"INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
				)
				.bind(
					skill.skillId,
					tenantId,
					normalizeNameForMatch(skill.skillName),
					skill.skillName,
					skill.createdByUserId,
					skill.createdAt,
				),
			...skillWorks.map((skillWork) =>
				this.skillWorkStatement({ tenantId, skillWork }),
			),
		]);
	}

	async saveSkillWorks(input: {
		tenantId: TenantId;
		skillWorks: SkillWork[];
	}): Promise<void> {
		if (input.skillWorks.length === 0) return;
		await this.database.batch(
			input.skillWorks.map((skillWork) =>
				this.skillWorkStatement({ tenantId: input.tenantId, skillWork }),
			),
		);
	}

	private skillWorkStatement(input: {
		tenantId: TenantId;
		skillWork: SkillWork;
	}) {
		return this.database
			.prepare(
				"INSERT INTO skill_works (skill_id, tenant_id, work_id, link_status) VALUES (?, ?, ?, ?) ON CONFLICT (skill_id, work_id) DO UPDATE SET link_status = excluded.link_status",
			)
			.bind(
				input.skillWork.skillId,
				input.tenantId,
				input.skillWork.workId,
				input.skillWork.linkStatus,
			);
	}

	async findSkillById(input: {
		tenantId: TenantId;
		skillId: SkillId;
	}): Promise<Skill | null> {
		const row = await this.database
			.prepare("SELECT * FROM skills WHERE tenant_id = ? AND skill_id = ?")
			.bind(input.tenantId, input.skillId)
			.first<SkillRow>();
		return row === null ? null : mapSkill(row);
	}

	async findSkillByNormalizedName(input: {
		tenantId: TenantId;
		normalizedSkillName: string;
	}): Promise<Skill | null> {
		const row = await this.database
			.prepare(
				"SELECT * FROM skills WHERE tenant_id = ? AND normalized_skill_name = ?",
			)
			.bind(input.tenantId, input.normalizedSkillName)
			.first<SkillRow>();
		return row === null ? null : mapSkill(row);
	}

	async listSkills(input: { tenantId: TenantId }): Promise<Skill[]> {
		const result = await this.database
			.prepare(
				"SELECT * FROM skills WHERE tenant_id = ? ORDER BY created_at, skill_id",
			)
			.bind(input.tenantId)
			.all<SkillRow>();
		return result.results.map(mapSkill);
	}

	async listSkillWorks(input: {
		tenantId: TenantId;
		skillId: SkillId;
	}): Promise<SkillWork[]> {
		const result = await this.database
			.prepare(
				"SELECT skill_id, work_id, link_status FROM skill_works WHERE tenant_id = ? AND skill_id = ? ORDER BY work_id",
			)
			.bind(input.tenantId, input.skillId)
			.all<SkillWorkRow>();
		return result.results.map(mapSkillWork);
	}

	async listSkillWorksByTenant(input: {
		tenantId: TenantId;
	}): Promise<SkillWork[]> {
		const result = await this.database
			.prepare(
				"SELECT skill_id, work_id, link_status FROM skill_works WHERE tenant_id = ? ORDER BY skill_id, work_id",
			)
			.bind(input.tenantId)
			.all<SkillWorkRow>();
		return result.results.map(mapSkillWork);
	}
}
