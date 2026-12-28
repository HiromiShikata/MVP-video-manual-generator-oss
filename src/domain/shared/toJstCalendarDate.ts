export type JstCalendarDateResult =
	| { status: "ok"; jstCalendarDate: string }
	| { status: "error"; reason: "invalidInstant" };

const iso8601InstantPattern =
	/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/;

export const toJstCalendarDate = (
	utcInstant: string,
): JstCalendarDateResult => {
	if (!iso8601InstantPattern.test(utcInstant))
		return { status: "error", reason: "invalidInstant" };

	const [yearText, monthText, dayText] = utcInstant.slice(0, 10).split("-");
	const inputYear = Number(yearText);
	const inputMonth = Number(monthText);
	const inputDay = Number(dayText);
	const inputCalendarDate = new Date(0);
	inputCalendarDate.setUTCHours(0, 0, 0, 0);
	inputCalendarDate.setUTCFullYear(inputYear, inputMonth - 1, inputDay);
	if (
		inputCalendarDate.getUTCFullYear() !== inputYear ||
		inputCalendarDate.getUTCMonth() !== inputMonth - 1 ||
		inputCalendarDate.getUTCDate() !== inputDay
	)
		return { status: "error", reason: "invalidInstant" };

	const instant = new Date(utcInstant);
	if (Number.isNaN(instant.getTime()))
		return { status: "error", reason: "invalidInstant" };

	const jstInstantMilliseconds = instant.getTime() + 9 * 60 * 60 * 1000;
	const jstInstant = new Date(jstInstantMilliseconds);
	const year = jstInstant.getUTCFullYear().toString().padStart(4, "0");
	const month = (jstInstant.getUTCMonth() + 1).toString().padStart(2, "0");
	const day = jstInstant.getUTCDate().toString().padStart(2, "0");

	return { status: "ok", jstCalendarDate: `${year}-${month}-${day}` };
};
