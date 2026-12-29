export const clientIpAddressOf = (request: Request): string | null => {
	const value = request.headers.get("cf-connecting-ip");
	return value === null || value === "" ? null : value;
};
