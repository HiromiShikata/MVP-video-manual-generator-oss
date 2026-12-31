import type { ManualId, TenantId, UserId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualReading } from "../../domain/skill/ManualReading";
import type {
	ManualReadingRepository,
	ManualReadingStatus,
} from "../../domain/skill/ManualReadingRepository";
import type { D1SkillDatabase } from "./D1SkillDatabase";

type ManualReadingRow = {
	manual_id: string;
	manual_version_number: number;
	reader_user_id: string;
	completed_at: string;
};

const mapManualReading = (row: ManualReadingRow): ManualReading => ({
	manualId: row.manual_id as ManualId,
	manualVersionNumber: row.manual_version_number,
	readerUserId: row.reader_user_id as UserId,
	completedAt: row.completed_at as UtcIso8601,
});

export class D1ManualReadingRepository implements ManualReadingRepository {
	constructor(private readonly database: D1SkillDatabase) {}

	async saveManualReading(input: {
		tenantId: TenantId;
		reading: ManualReading;
	}): Promise<void> {
		const { tenantId, reading } = input;
		await this.database
			.prepare(
				"INSERT INTO manual_readings (tenant_id, manual_id, manual_version_number, reader_user_id, completed_at) VALUES (?, ?, ?, ?, ?)",
			)
			.bind(
				tenantId,
				reading.manualId,
				reading.manualVersionNumber,
				reading.readerUserId,
				reading.completedAt,
			)
			.run();
	}

	async listManualReadings(input: {
		tenantId: TenantId;
		manualId: ManualId;
	}): Promise<ManualReading[]> {
		const result = await this.database
			.prepare(
				"SELECT manual_id, manual_version_number, reader_user_id, completed_at FROM manual_readings WHERE tenant_id = ? AND manual_id = ? ORDER BY completed_at, reader_user_id",
			)
			.bind(input.tenantId, input.manualId)
			.all<ManualReadingRow>();
		return result.results.map(mapManualReading);
	}

	async listManualReadingStatuses(input: {
		tenantId: TenantId;
		readerUserId: UserId;
	}): Promise<ManualReadingStatus[]> {
		const result = await this.database
			.prepare(
				`SELECT m.manual_id AS manual_id, cv.manual_version_number AS current_version_number, r.completed_at AS completed_at
				FROM manuals m
				INNER JOIN works w ON w.work_id = m.work_id
				INNER JOIN work_analyses wa ON wa.work_analysis_id = w.work_analysis_id
				INNER JOIN manual_versions cv ON cv.manual_id = m.manual_id
					AND cv.manual_version_number = (SELECT MAX(v.manual_version_number) FROM manual_versions v WHERE v.manual_id = m.manual_id)
				LEFT JOIN manual_readings r ON r.tenant_id = wa.tenant_id AND r.manual_id = cv.manual_id
					AND r.manual_version_number = cv.manual_version_number AND r.reader_user_id = ?
				WHERE wa.tenant_id = ?
				ORDER BY m.manual_id`,
			)
			.bind(input.readerUserId, input.tenantId)
			.all<{
				manual_id: string;
				current_version_number: number;
				completed_at: string | null;
			}>();
		return result.results.map((row) => ({
			manualId: row.manual_id as ManualId,
			currentVersionNumber: row.current_version_number,
			readAt:
				row.completed_at === null ? null : (row.completed_at as UtcIso8601),
		}));
	}

	async listManualReadingsByTenant(input: {
		tenantId: TenantId;
	}): Promise<ManualReading[]> {
		const result = await this.database
			.prepare(
				"SELECT manual_id, manual_version_number, reader_user_id, completed_at FROM manual_readings WHERE tenant_id = ? ORDER BY completed_at, reader_user_id",
			)
			.bind(input.tenantId)
			.all<ManualReadingRow>();
		return result.results.map(mapManualReading);
	}
}
