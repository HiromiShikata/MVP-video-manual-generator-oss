import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useBrandTheme } from "./useBrandTheme";

afterEach(() => {
	delete document.documentElement.dataset.brand;
	delete document.documentElement.dataset.sidebar;
});

describe("useBrandTheme", () => {
	it.each([
		{
			name: "brand off keeps both attributes absent",
			brandEnabled: false,
			lightSidebar: false,
			expectedBrand: undefined,
			expectedSidebar: undefined,
		},
		{
			name: "brand on with skill-map off keeps the navy sidebar",
			brandEnabled: true,
			lightSidebar: false,
			expectedBrand: "on",
			expectedSidebar: undefined,
		},
		{
			name: "brand on with skill-map on switches to the light sidebar",
			brandEnabled: true,
			lightSidebar: true,
			expectedBrand: "on",
			expectedSidebar: "light",
		},
		{
			name: "brand off ignores the light sidebar",
			brandEnabled: false,
			lightSidebar: true,
			expectedBrand: undefined,
			expectedSidebar: undefined,
		},
	])(
		"$name",
		({ brandEnabled, lightSidebar, expectedBrand, expectedSidebar }) => {
			renderHook(() => useBrandTheme(brandEnabled, lightSidebar));
			expect(document.documentElement.dataset.brand).toBe(expectedBrand);
			expect(document.documentElement.dataset.sidebar).toBe(expectedSidebar);
		},
	);
});
