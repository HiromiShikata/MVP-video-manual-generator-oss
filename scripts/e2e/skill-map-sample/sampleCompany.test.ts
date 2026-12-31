import { expect, it } from "vitest";
import { buildSkillMapSampleStatements } from "./sampleCompany";

const instantPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

const tokyoClock = new Intl.DateTimeFormat("en-US", {
	timeZone: "Asia/Tokyo",
	hourCycle: "h23",
	hour: "2-digit",
	minute: "2-digit",
});

const tokyoMinuteOfDay = (instant: string): number => {
	const parts = tokyoClock.formatToParts(new Date(instant));
	const hour = Number(parts.find((part) => part.type === "hour")?.value);
	const minute = Number(parts.find((part) => part.type === "minute")?.value);
	return hour * 60 + minute;
};

const statements = buildSkillMapSampleStatements("dummy-password-hash");
const values = statements.flatMap((statement) => statement.values);
const instants = values.filter(
	(value): value is string =>
		typeof value === "string" && instantPattern.test(value),
);

it("writes instants that all fall between 09:00 and 17:59 in Tokyo time, having checked at least one", () => {
	const outsideOfficeHours = instants
		.map((instant) => ({
			instant,
			tokyoMinuteOfDay: tokyoMinuteOfDay(instant),
		}))
		.filter(
			({ tokyoMinuteOfDay }) =>
				tokyoMinuteOfDay < 9 * 60 || tokyoMinuteOfDay >= 18 * 60,
		);
	expect(instants.length).toBeGreaterThan(0);
	expect(outsideOfficeHours).toEqual([]);
});

it("labels the sample tenant name as sample data in the tenant insert", () => {
	const tenantStatement = statements.find((statement) =>
		statement.query.startsWith("INSERT INTO tenants"),
	);
	expect(tenantStatement).toBeDefined();
	expect(
		tenantStatement?.values.some(
			(value) => typeof value === "string" && value.includes("サンプルデータ"),
		),
	).toBe(true);
});

it("writes no statement value containing a semicolon, having checked at least one value", () => {
	const valuesWithSemicolon = values.filter(
		(value) => typeof value === "string" && value.includes(";"),
	);
	expect(values.length).toBeGreaterThan(0);
	expect(valuesWithSemicolon).toEqual([]);
});
