import { useLayoutEffect } from "react";
import { productNameFor } from "./brand";

export const useBrandTheme = (brandEnabled: boolean): void => {
	useLayoutEffect(() => {
		const root = document.documentElement;
		if (brandEnabled) root.dataset.brand = "on";
		else delete root.dataset.brand;
		document.title = productNameFor(brandEnabled);
	}, [brandEnabled]);
};
