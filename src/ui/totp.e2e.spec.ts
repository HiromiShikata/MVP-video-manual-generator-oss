import { createHmac } from "node:crypto";
import { type Page, expect, test } from "@playwright/test";
import {
	e2eTotpMemberLoginEmail,
	e2eTotpMemberLoginPassword,
	e2eTotpOwnerLoginEmail,
	e2eTotpOwnerLoginPassword,
} from "../e2e/loginFixture";

const decodeBase32 = (value: string): Buffer => {
	const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
	let bits = "";
	for (const character of value.replaceAll("=", ""))
		bits += alphabet.indexOf(character).toString(2).padStart(5, "0");
	const bytes: number[] = [];
	for (let index = 0; index + 8 <= bits.length; index += 8)
		bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
	return Buffer.from(bytes);
};

const totpCode = (secret: string, time = Date.now()): string => {
	const counter = Math.floor(time / 30_000);
	const message = Buffer.alloc(8);
	message.writeBigInt64BE(BigInt(counter));
	const digest = createHmac("sha1", decodeBase32(secret))
		.update(message)
		.digest();
	const offset = digest[digest.length - 1] & 0x0f;
	const value =
		((digest[offset] & 0x7f) << 24) |
		(digest[offset + 1] << 16) |
		(digest[offset + 2] << 8) |
		digest[offset + 3];
	return String(value % 1_000_000).padStart(6, "0");
};

const login = async (page: Page, email: string, password: string) => {
	await page.goto("/");
	await page.getByLabel("メールアドレス").fill(email);
	await page.getByLabel("パスワード").fill(password);
	await page.getByRole("button", { name: "ログイン" }).click();
};

test("@flag-on supports enrolment, TOTP and recovery login, tenant requirement, and forced enrolment", async ({
	page,
	context,
}) => {
	await login(page, e2eTotpOwnerLoginEmail, e2eTotpOwnerLoginPassword);
	await page.getByRole("link", { name: "アカウント" }).click();
	await page.getByRole("button", { name: "設定する" }).click();
	const secret = await page.getByText(/^[A-Z2-7]{16,}$/).textContent();
	expect(secret).not.toBeNull();
	await page.getByLabel("6桁のコード").fill(totpCode(secret ?? ""));
	await page.getByRole("button", { name: "確認" }).click();
	const recoveryCodeItems = page.getByRole("listitem");
	await expect(recoveryCodeItems).toHaveCount(10);
	const recoveryCode =
		(await recoveryCodeItems.first().textContent())?.trim() ?? "";
	expect(recoveryCode).toMatch(/^[a-z0-9]{5}-[a-z0-9]{5}$/);
	await page.getByRole("button", { name: "保管しました" }).click();

	await context.clearCookies();
	await login(page, e2eTotpOwnerLoginEmail, e2eTotpOwnerLoginPassword);
	await page
		.getByLabel("認証コードまたはリカバリーコード")
		.fill(totpCode(secret ?? "", Date.now() + 30_000));
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("banner")).toBeVisible();

	await context.clearCookies();
	await login(page, e2eTotpOwnerLoginEmail, e2eTotpOwnerLoginPassword);
	await page.getByLabel("認証コードまたはリカバリーコード").fill(recoveryCode);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("banner")).toBeVisible();

	await page.getByRole("link", { name: "設定" }).click();
	const tenantTotpRequired = page.getByLabel(
		"全ユーザーに二要素認証を必須にする",
	);
	await tenantTotpRequired.click();
	await expect(tenantTotpRequired).toBeChecked();
	await expect(page.getByText(e2eTotpMemberLoginEmail)).toBeVisible();
	await page.getByRole("button", { name: "登録コードを発行" }).click();
	const enrollmentCode =
		(
			await page
				.getByText(/^[a-z0-9-]+$/)
				.last()
				.textContent()
		)?.trim() ?? "";
	expect(enrollmentCode).toMatch(/^[a-z0-9-]+$/);

	await context.clearCookies();
	await login(page, e2eTotpMemberLoginEmail, e2eTotpMemberLoginPassword);
	await page.getByLabel("登録コード").fill(enrollmentCode);
	await page.getByRole("button", { name: "次へ" }).click();
	await expect(
		page.getByRole("img", { name: "認証アプリ用QRコード" }),
	).toBeVisible();
	const memberSecret = await page.getByText(/^[A-Z2-7]{16,}$/).textContent();
	expect(memberSecret).not.toBeNull();
	await page.getByLabel("6桁のコード").fill(totpCode(memberSecret ?? ""));
	await page.getByRole("button", { name: "確認" }).click();
	await page.getByRole("button", { name: "保管しました" }).click();
	await expect(page.getByRole("banner")).toBeVisible();
});

test("@flag-off does not show account or settings navigation", async ({
	page,
}) => {
	await login(page, e2eTotpOwnerLoginEmail, e2eTotpOwnerLoginPassword);

	await expect(page.getByRole("link", { name: "アカウント" })).toHaveCount(0);
	await expect(page.getByRole("link", { name: "設定" })).toHaveCount(0);
});
