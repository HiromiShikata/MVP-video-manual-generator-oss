import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ModalDialog } from "./ModalDialog";

function Harness({ onClose }: { onClose: () => void }) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<button type="button" onClick={() => setOpen(true)}>
				開く
			</button>
			<ModalDialog
				open={open}
				title="ユーザーを編集"
				subtitle="alice@example.com"
				onClose={() => {
					onClose();
					setOpen(false);
				}}
				footer={<button type="button">保存</button>}
			>
				<input aria-label="名前" />
			</ModalDialog>
		</>
	);
}

describe("ModalDialog", () => {
	it("renders nothing while closed", () => {
		render(
			<ModalDialog open={false} title="題名" onClose={() => undefined}>
				本文
			</ModalDialog>,
		);
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("renders a labelled modal dialog with title, subtitle, body, and footer", () => {
		render(
			<ModalDialog
				open
				title="ユーザーを編集"
				subtitle="alice@example.com"
				onClose={() => undefined}
				footer={<button type="button">保存</button>}
			>
				本文
			</ModalDialog>,
		);
		const dialog = screen.getByRole("dialog", { name: "ユーザーを編集" });
		expect(dialog).toHaveAttribute("aria-modal", "true");
		expect(dialog).toHaveTextContent("alice@example.com");
		expect(dialog).toHaveTextContent("本文");
		expect(screen.getByRole("button", { name: "保存" })).toBeInTheDocument();
	});

	it.each([
		{ action: "close button", key: undefined },
		{ action: "Escape key", key: "Escape" },
	])("calls onClose from the $action", ({ key }) => {
		const onClose = vi.fn();
		render(
			<ModalDialog open title="題名" onClose={onClose}>
				本文
			</ModalDialog>,
		);
		if (key === undefined)
			fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
		else fireEvent.keyDown(screen.getByRole("dialog"), { key });
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("moves focus into the dialog on open and returns it to the opener on close", () => {
		const onClose = vi.fn();
		render(<Harness onClose={onClose} />);
		const opener = screen.getByRole("button", { name: "開く" });
		opener.focus();
		fireEvent.click(opener);
		expect(screen.getByRole("button", { name: "閉じる" })).toHaveFocus();
		fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(opener).toHaveFocus();
	});

	it("keeps Tab focus inside the dialog", () => {
		render(
			<ModalDialog
				open
				title="題名"
				onClose={() => undefined}
				footer={<button type="button">保存</button>}
			>
				<input aria-label="名前" />
			</ModalDialog>,
		);
		const dialog = screen.getByRole("dialog");
		const save = screen.getByRole("button", { name: "保存" });
		save.focus();
		fireEvent.keyDown(dialog, { key: "Tab" });
		expect(screen.getByRole("button", { name: "閉じる" })).toHaveFocus();
		fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
		expect(save).toHaveFocus();
	});
});
