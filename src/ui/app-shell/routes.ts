export const routeCodes = [
	"requests",
	"recordings",
	"works",
	"workNotes",
	"manualDrafts",
	"inquiries",
	"manuals",
	"users",
	"organizations",
	"positions",
	"roles",
	"skills",
	"userSkills",
	"settings",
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

export const skillRouteCodes: readonly RouteCode[] = ["skills", "userSkills"];

export const defaultRouteCode: RouteCode = "requests";

export const routeLabels: Record<RouteCode, string> = {
	requests: "依頼",
	recordings: "録画",
	works: "業務",
	workNotes: "業務メモ",
	manualDrafts: "マニュアルの案",
	inquiries: "問い合わせ",
	manuals: "マニュアル",
	users: "ユーザー",
	organizations: "組織",
	positions: "役職",
	roles: "ロール",
	skills: "スキルマップ",
	userSkills: "自分のスキル",
	settings: "設定",
};

const routePathSegmentOfCode: Partial<Record<RouteCode, string>> = {
	workNotes: "work-notes",
	manualDrafts: "manual-drafts",
};

export const routePathOf = (
	code: RouteCode,
	detailId?: string | null,
): string => {
	if (code === "userSkills")
		return detailId === null || detailId === undefined
			? "/users"
			: `/users/${encodeURIComponent(detailId)}/skills`;
	const segment = routePathSegmentOfCode[code] ?? code;
	return detailId === null || detailId === undefined
		? `/${segment}`
		: `/${segment}/${encodeURIComponent(detailId)}`;
};

export const routeOfPathname = (pathname: string): AppRoute => {
	const userSkillsMatch = /^\/users\/([^/]+)\/skills$/.exec(pathname);
	if (userSkillsMatch !== null) {
		try {
			return {
				code: "userSkills",
				detailId: decodeURIComponent(userSkillsMatch[1]),
			};
		} catch {
			return { code: defaultRouteCode, detailId: null };
		}
	}
	const match = /^\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
	if (match === null) return { code: defaultRouteCode, detailId: null };
	const code = routeCodes.find(
		(routeCode) =>
			(routePathSegmentOfCode[routeCode] ?? routeCode) === match[1],
	);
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
