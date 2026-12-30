import { api } from './api';

export interface Payment { id: string; purpose: 'parcel' | 'deposit'; amount: number; parcelId: string | null; at: string; refund: 'refunding' | 'refunded' | 'kept' | null }
export interface Earning { id: string; parcelId: string; amount: number; paid: boolean; reference: string | null; at: string }

export const loadPayments = () => api<{ payments: Payment[]; earnings: Earning[] }>('/api/payments');
