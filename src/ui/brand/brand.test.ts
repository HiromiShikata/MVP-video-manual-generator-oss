import { describe, expect, it } from "vitest";
import { BRAND_FEATURE_FLAG } from "../../featureFlags";
import { productNameFor } from "./brand";

describe("brand feature flag", () => {
	it("uses the flag name brand", () => {
		expect(BRAND_FEATURE_FLAG).toBe("brand");
	});

	it("names the product by the flag state", () => {
		expect(productNameFor(false)).toBe("AIマニュアル自動作成");
		expect(productNameFor(true)).toBe("業務手順書メーカー");
	});
});
