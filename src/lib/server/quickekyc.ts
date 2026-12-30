import { ApiError } from './errors';

export interface KycResponse<T> {
  data: T;
  message: string | null;
  status: 'success' | 'error';
  request_id: number;
}

export async function quickekyc<T>(path: string, body: Record<string, unknown>): Promise<KycResponse<T>> {
  const key = process.env.NODE_ENV === 'production' ? process.env.QUICKEKYC_API_KEY_PRODUCTION : process.env.QUICKEKYC_API_KEY_SANDBOX;
  if (!key) {
    console.error('QuickeKYC API key is not set');
    throw new ApiError(503, 'Aadhaar verification is not available yet.');
  }
  let response: Response;
  try {
    response = await fetch(`https://api.quickekyc.com/api/v1/aadhaar-v2/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, ...body }),
      cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new ApiError(504, 'Aadhaar verification timed out. Please try again.');
  }
  if (!response.ok) {
    console.error(`QuickeKYC ${path} failed with status`, response.status);
    throw new ApiError(502, 'Aadhaar verification is unavailable right now. Please try again later.');
  }
  return response.json();
}
