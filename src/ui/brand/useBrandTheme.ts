import { useLayoutEffect } from "react";
import { productNameFor } from "./brand";

export const useBrandTheme = (
	brandEnabled: boolean,
	lightSidebar: boolean,
): void => {
	useLayoutEffect(() => {
		const root = document.documentElement;
		if (brandEnabled) root.dataset.brand = "on";
		else delete root.dataset.brand;
		if (brandEnabled && lightSidebar) root.dataset.sidebar = "light";
		else delete root.dataset.sidebar;
		document.title = productNameFor(brandEnabled);
	}, [brandEnabled, lightSidebar]);
};
