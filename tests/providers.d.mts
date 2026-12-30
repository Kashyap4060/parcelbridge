export const SECRET: string;
export const HOOK: string;
export const bookings: Map<string, unknown>;
export function sign(text: string, secret: string): string;
export function install(): void;
