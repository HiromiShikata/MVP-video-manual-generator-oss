import { X } from "lucide-react";
import {
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useId,
	useRef,
} from "react";

export type ModalDialogProps = {
	open: boolean;
	title: string;
	subtitle?: string;
	onClose: () => void;
	children: ReactNode;
	footer?: ReactNode;
	widthClassName?: string;
};

const focusableSelector = [
	"button:not([disabled])",
	"a[href]",
	"input:not([disabled]):not([type='hidden'])",
	"select:not([disabled])",
	"textarea:not([disabled])",
	"[tabindex]:not([tabindex='-1'])",
].join(",");

const focusableElementsIn = (container: HTMLElement): HTMLElement[] =>
	Array.from(container.querySelectorAll<HTMLElement>(focusableSelector));

export function ModalDialog({
	open,
	title,
	subtitle,
	onClose,
	children,
	footer,
	widthClassName = "md:max-w-[480px]",
}: ModalDialogProps) {
	const titleId = useId();
	const dialogRef = useRef<HTMLDialogElement>(null);
	const onCloseRef = useRef(onClose);
	useEffect(() => {
		onCloseRef.current = onClose;
	}, [onClose]);

	useEffect(() => {
		if (!open) return;
		const returnFocusTarget = document.activeElement;
		const dialog = dialogRef.current;
		const firstFocusable = dialog ? focusableElementsIn(dialog)[0] : undefined;
		(firstFocusable ?? dialog)?.focus();
		return () => {
			if (returnFocusTarget instanceof HTMLElement) returnFocusTarget.focus();
		};
	}, [open]);

	if (!open) return null;

	const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
		if (event.key === "Escape") {
			event.preventDefault();
			onCloseRef.current();
			return;
		}
		if (event.key !== "Tab" || dialogRef.current === null) return;
		const focusable = focusableElementsIn(dialogRef.current);
		if (focusable.length === 0) return;
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		const active = document.activeElement;
		if (event.shiftKey && (active === first || active === dialogRef.current)) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && active === last) {
			event.preventDefault();
			first.focus();
		}
	};

	return (
		<div className="fixed inset-0 z-50 flex items-stretch justify-center bg-neutral-900/40 p-0 md:items-center md:p-6">
			<dialog
				ref={dialogRef}
				open
				aria-modal="true"
				aria-labelledby={titleId}
				tabIndex={-1}
				onKeyDown={handleKeyDown}
				className={`relative m-0 flex max-h-full w-full flex-col overflow-auto border-0 bg-white p-5 text-neutral-900 shadow-lg md:rounded-lg md:p-6 ${widthClassName}`}
			>
				<button
					type="button"
					aria-label="閉じる"
					onClick={onClose}
					className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
				>
					<X size={16} aria-hidden="true" />
				</button>
				<h2
					id={titleId}
					className="pr-10 text-lg font-semibold text-neutral-900"
				>
					{title}
				</h2>
				{subtitle ? (
					<p className="mt-1 break-all text-xs text-neutral-500">{subtitle}</p>
				) : null}
				<div className="mt-6">{children}</div>
				{footer ? (
					<div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>
				) : null}
			</dialog>
		</div>
	);
}
