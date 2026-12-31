import { useEffect, useState } from "react";
import {
	type AppRoute,
	type RouteCode,
	routeOfPathname,
	routePathOf,
} from "../app-shell/routes";

export const useAppRoute = (): {
	activeRoute: RouteCode;
	activeDetailId: string | null;
	navigateTo: (
		code: RouteCode,
		detailId?: string | null,
		options?: { replace?: boolean },
	) => void;
} => {
	const [activeAppRoute, setActiveAppRoute] = useState<AppRoute>(() =>
		routeOfPathname(window.location.pathname),
	);
	useEffect(() => {
		const canonicalPath = routePathOf(
			activeAppRoute.code,
			activeAppRoute.detailId,
		);
		if (window.location.pathname !== canonicalPath) {
			window.history.replaceState({}, "", canonicalPath);
		}
	}, [activeAppRoute]);
	useEffect(() => {
		const handlePopState = () => {
			setActiveAppRoute(routeOfPathname(window.location.pathname));
		};
		window.addEventListener("popstate", handlePopState);
		return () => window.removeEventListener("popstate", handlePopState);
	}, []);
	const navigateTo = (
		code: RouteCode,
		detailId?: string | null,
		options?: { replace?: boolean },
	) => {
		const nextAppRoute: AppRoute = {
			code,
			detailId: detailId ?? null,
		};
		if (
			nextAppRoute.code === activeAppRoute.code &&
			nextAppRoute.detailId === activeAppRoute.detailId
		)
			return;
		const nextPath = routePathOf(nextAppRoute.code, nextAppRoute.detailId);
		if (options?.replace === true)
			window.history.replaceState({}, "", nextPath);
		else window.history.pushState({}, "", nextPath);
		setActiveAppRoute(nextAppRoute);
	};
	return {
		activeRoute: activeAppRoute.code,
		activeDetailId: activeAppRoute.detailId,
		navigateTo,
	};
};
