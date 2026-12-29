export const routeCodes = [
	"requests",
	"recordings",
	"works",
	"manuals",
	"users",
	"organizations",
	"positions",
	"roles",
	"auditLogs",
] as const;

export type RouteCode = (typeof routeCodes)[number];

export type AppRoute = { code: RouteCode; detailId: string | null };

export const primaryRouteCodes: readonly RouteCode[] = [
	"requests",
	"recordings",
	"works",
	"manuals",
];

export const adminRouteCodes: readonly RouteCode[] = [
	"users",
	"organizations",
	"positions",
	"roles",
];

export const defaultRouteCode: RouteCode = "requests";

export const routeLabels: Record<RouteCode, string> = {
	requests: "依頼",
	recordings: "録画",
	works: "業務",
	manuals: "マニュアル",
	users: "ユーザー",
	organizations: "組織",
	positions: "役職",
	roles: "ロール",
	auditLogs: "監査ログ",
};

export const routePathOf = (
	code: RouteCode,
	detailId?: string | null,
): string =>
	code === "auditLogs"
		? "/audit-logs"
		: detailId === null || detailId === undefined
			? `/${code}`
			: `/${code}/${encodeURIComponent(detailId)}`;

export const routeOfPathname = (pathname: string): AppRoute => {
	if (pathname === "/audit-logs") return { code: "auditLogs", detailId: null };
	const match = /^\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
	if (match === null) return { code: defaultRouteCode, detailId: null };
	const code = routeCodes.find((routeCode) => routeCode === match[1]);
	if (code === undefined) return { code: defaultRouteCode, detailId: null };
	if (match[2] === undefined) return { code, detailId: null };
	try {
		return { code, detailId: decodeURIComponent(match[2]) };
	} catch {
		return { code: defaultRouteCode, detailId: null };
	}
};

export const routeCodeOfPathname = (pathname: string): RouteCode =>
	routeOfPathname(pathname).code;
