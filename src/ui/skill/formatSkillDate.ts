const twoDigits = (value: number): string => String(value).padStart(2, "0");

export const formatSkillDate = (isoDateTime: string): string => {
	const date = new Date(isoDateTime);
	return `${date.getFullYear()}/${twoDigits(date.getMonth() + 1)}/${twoDigits(date.getDate())}`;
};
