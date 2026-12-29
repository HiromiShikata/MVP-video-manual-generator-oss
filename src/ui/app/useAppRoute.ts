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
	navigateTo: (code: RouteCode, detailId?: string | null) => void;
} => {
	const [activeAppRoute, setActiveAppRoute] = useState<AppRoute>(() =>
		routeOfPathname(window.location.pathname),
	);
	useEffect(() => {
		if (
			window.location.pathname === "/password-reset" ||
			window.location.pathname === "/password-reset/confirm"
		)
			return;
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
	const navigateTo = (code: RouteCode, detailId?: string | null) => {
		const nextAppRoute: AppRoute = {
			code,
			detailId: detailId ?? null,
		};
		if (
			nextAppRoute.code === activeAppRoute.code &&
			nextAppRoute.detailId === activeAppRoute.detailId
		)
			return;
		window.history.pushState(
			{},
			"",
			routePathOf(nextAppRoute.code, nextAppRoute.detailId),
		);
		setActiveAppRoute(nextAppRoute);
	};
	return {
		activeRoute: activeAppRoute.code,
		activeDetailId: activeAppRoute.detailId,
		navigateTo,
	};
};
