import { useEffect } from "react";
import { productNameFor } from "./brand";

// The brand flag switches the colour variables in styles.css through the root
// element's data-brand attribute, and the browser tab title through document.title.
export const useBrandTheme = (brandEnabled: boolean): void => {
	useEffect(() => {
		const root = document.documentElement;
		if (brandEnabled) root.dataset.brand = "on";
		else delete root.dataset.brand;
		document.title = productNameFor(brandEnabled);
	}, [brandEnabled]);
};
