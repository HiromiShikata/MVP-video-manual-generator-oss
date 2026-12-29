export const CURRENT_PRODUCT_NAME = "AIマニュアル自動作成";
export const BRANDED_PRODUCT_NAME = "業務手順書メーカー";

export const productNameFor = (brandEnabled: boolean): string =>
	brandEnabled ? BRANDED_PRODUCT_NAME : CURRENT_PRODUCT_NAME;
