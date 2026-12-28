import { describe, expect, it } from "vitest";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { UserId } from "../shared/ids";
import type { UsageCount } from "./UsageCount";
import type { CountedOperation } from "./UsageCount";
import type { UsageCountRepository } from "./UsageCountRepository";
import { consumeDailyOperation } from "./consumeDailyOperation";

const userOne = "user-1" as UserId;
const userTwo = "user-2" as UserId;
const occurredAt = "2026-12-23T14:00:00Z" as UtcIso8601;

class InMemoryUsageCountRepository implements UsageCountRepository {
	readonly usageCounts = new Map<string, UsageCount>();
	readonly savedUsageCounts: UsageCount[] = [];
	async findUsageCount(input: { userId: UserId; usageDayJst: string }) {
		return this.usageCounts.get(`${input.userId}:${input.usageDayJst}`) ?? null;
	}
	async saveUsageCount(usageCount: UsageCount) {
		this.usageCounts.set(
			`${usageCount.userId}:${usageCount.usageDayJst}`,
			usageCount,
		);
		this.savedUsageCounts.push(usageCount);
	}
	async compareAndSaveUsageCount(input: {
		expectedCountedOperationCount: number | null;
		usageCount: UsageCount;
	}) {
		const key = `${input.usageCount.userId}:${input.usageCount.usageDayJst}`;
		const storedCount =
			this.usageCounts.get(key)?.countedOperationCount ?? null;
		if (storedCount !== input.expectedCountedOperationCount) return false;
		this.usageCounts.set(key, input.usageCount);
		this.savedUsageCounts.push(input.usageCount);
		return true;
	}
}

class GatedReadUsageCountRepository extends InMemoryUsageCountRepository {
	private readCount = 0;
	private openGate: () => void = () => undefined;
	private readonly gate = new Promise<void>((resolve) => {
		this.openGate = resolve;
	});
	override async findUsageCount(input: {
		userId: UserId;
		usageDayJst: string;
	}) {
		const found = await super.findUsageCount(input);
		this.readCount += 1;
		if (this.readCount === 2) this.openGate();
		await this.gate;
		return found;
	}
}

class ConflictingUsageCountRepository extends InMemoryUsageCountRepository {
	private readCount = 0;
	override async findUsageCount(input: {
		userId: UserId;
		usageDayJst: string;
	}) {
		this.readCount += 1;
		return {
			userId: input.userId,
			usageDayJst: input.usageDayJst,
			countedOperationCount: this.readCount % 9,
			dailyLimit: 10,
		};
	}
	override async compareAndSaveUsageCount() {
		return false;
	}
}

const consume = async (
	repository: InMemoryUsageCountRepository,
	userId: UserId,
	operation: CountedOperation,
	time = occurredAt,
) =>
	consumeDailyOperation({
		usageCountRepository: repository,
		userId,
		operation,
		occurredAt: time,
	});

describe("daily operation consumption", () => {
	it("counts the first operation and persists it", async () => {
		const repository = new InMemoryUsageCountRepository();
		const result = await consume(repository, userOne, "startSharingSession");
		expect(result).toMatchObject({
			status: "counted",
			usageCount: { countedOperationCount: 1 },
		});
		expect(repository.savedUsageCounts).toHaveLength(1);
	});

	it("allows ten operations and rejects the eleventh without saving a new count", async () => {
		const repository = new InMemoryUsageCountRepository();
		const results = [];
		for (let index = 0; index < 11; index += 1)
			results.push(await consume(repository, userOne, "requestVideoEdit"));
		expect(
			results.slice(0, 10).every((result) => result.status === "counted"),
		).toBe(true);
		expect(results[10]).toMatchObject({
			status: "limitReached",
			usageCount: { countedOperationCount: 10 },
		});
		expect(repository.savedUsageCounts).toHaveLength(10);
	});

	it("starts a new count at the JST day boundary", async () => {
		const repository = new InMemoryUsageCountRepository();
		for (let index = 0; index < 10; index += 1)
			await consume(
				repository,
				userOne,
				"regenerateManual",
				"2026-12-23T14:59:59Z" as UtcIso8601,
			);
		const result = await consume(
			repository,
			userOne,
			"startSharingSession",
			"2026-12-23T15:00:00Z" as UtcIso8601,
		);
		expect(result).toMatchObject({
			status: "counted",
			usageCount: { countedOperationCount: 1, usageDayJst: "2026-12-24" },
		});
	});

	it("keeps counts independent per user", async () => {
		const repository = new InMemoryUsageCountRepository();
		for (let index = 0; index < 10; index += 1)
			await consume(repository, userOne, "requestVideoEdit");
		const result = await consume(repository, userTwo, "requestVideoEdit");
		expect(result).toMatchObject({
			status: "counted",
			usageCount: { userId: userTwo, countedOperationCount: 1 },
		});
	});

	it("counts only one of two concurrent operations that read the same count", async () => {
		const repository = new GatedReadUsageCountRepository();
		repository.usageCounts.set(`${userOne}:2026-12-23`, {
			userId: userOne,
			usageDayJst: "2026-12-23",
			countedOperationCount: 9,
			dailyLimit: 10,
		});
		const results = await Promise.all([
			consume(repository, userOne, "requestVideoEdit"),
			consume(repository, userOne, "requestVideoEdit"),
		]);
		expect(results.map((result) => result.status).sort()).toEqual([
			"counted",
			"limitReached",
		]);
		expect(
			repository.usageCounts.get(`${userOne}:2026-12-23`)
				?.countedOperationCount,
		).toBe(10);
	});

	it("throws instead of counting an operation whose count it could not save", async () => {
		const repository = new ConflictingUsageCountRepository();
		await expect(
			consume(repository, userOne, "requestVideoEdit"),
		).rejects.toThrow(Error);
		expect(repository.savedUsageCounts).toHaveLength(0);
	});

	it.each<CountedOperation>([
		"startSharingSession",
		"requestVideoEdit",
		"regenerateManual",
	])("counts %s once", async (operation) => {
		const result = await consume(
			new InMemoryUsageCountRepository(),
			userOne,
			operation,
		);
		expect(result).toMatchObject({
			status: "counted",
			usageCount: { countedOperationCount: 1 },
		});
	});
});
