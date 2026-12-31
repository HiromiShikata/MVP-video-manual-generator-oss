import { useLayoutEffect } from "react";

export const useSkillMapTheme = (lightSidebarEnabled: boolean): void => {
	useLayoutEffect(() => {
		const root = document.documentElement;
		if (lightSidebarEnabled) root.dataset.skillMap = "on";
		else delete root.dataset.skillMap;
	}, [lightSidebarEnabled]);
};
