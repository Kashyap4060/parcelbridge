export const SECRET: string;
export const HOOK: string;
export const bookings: Map<string, unknown>;
export function sign(text: string, secret: string): string;
export function install(): void;
export const refunds: Map<string, { id: string; payment_id: string; amount: number; status: string }>;
