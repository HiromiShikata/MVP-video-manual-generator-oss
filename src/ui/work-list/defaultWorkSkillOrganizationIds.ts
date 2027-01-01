export const defaultWorkSkillOrganizationIds = (input: {
	recorderUserIds: string[];
	people: { userId: string; organizationId: string }[];
}): string[] => {
	const organizationIds: string[] = [];
	for (const person of input.people) {
		if (!input.recorderUserIds.includes(person.userId)) continue;
		if (organizationIds.includes(person.organizationId)) continue;
		organizationIds.push(person.organizationId);
	}
	return organizationIds;
};
