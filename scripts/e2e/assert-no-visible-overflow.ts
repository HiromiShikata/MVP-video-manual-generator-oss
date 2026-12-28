import { type Page, expect } from "@playwright/test";

export const expectNoVisibleOverflow = async (page: Page) => {
	const offenders = await page.evaluate(() => {
		const viewportWidth = window.innerWidth;
		return Array.from(document.querySelectorAll<HTMLElement>("body *"))
			.filter((element) => {
				const style = getComputedStyle(element);
				const rect = element.getBoundingClientRect();
				if (
					rect.width === 0 ||
					rect.height === 0 ||
					rect.right <= viewportWidth
				)
					return false;
				if (
					style.textOverflow === "ellipsis" &&
					(style.overflowX === "hidden" || style.overflow === "hidden")
				)
					return false;
				let ancestor = element.parentElement;
				while (ancestor !== null) {
					if (["auto", "scroll"].includes(getComputedStyle(ancestor).overflowX))
						return false;
					ancestor = ancestor.parentElement;
				}
				return true;
			})
			.map((element) => ({
				tagName: element.tagName,
				className: element.className,
				text: element.textContent?.trim().slice(0, 80),
				right: element.getBoundingClientRect().right,
			}));
	});
	expect(offenders).toEqual([]);
};
