export const auditLogRouteOf = (method: string, pathname: string) => {
	const parts = pathname.split("/");
	const normalized = parts.map((part, index) =>
		index >= 3 && index % 2 === 1 ? ":id" : part,
	);
	return {
		operation: `${method.toUpperCase()} ${normalized.join("/")}`,
		targetKind: parts[2] ?? null,
		targetId: parts[3] ?? null,
	};
};
