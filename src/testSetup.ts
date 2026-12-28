import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
afterEach(cleanup);

if (typeof Blob.prototype.arrayBuffer !== "function") {
	Object.defineProperty(Blob.prototype, "arrayBuffer", {
		configurable: true,
		value: function arrayBuffer(this: Blob): Promise<ArrayBuffer> {
			return new Promise((resolve, reject) => {
				const reader = new FileReader();
				reader.onload = () => resolve(reader.result as ArrayBuffer);
				reader.onerror = () => reject(reader.error);
				reader.readAsArrayBuffer(this);
			});
		},
	});
}
