/** Parcel pricing. The API charges with this; the calculator page previews with it. */
export const RATES = { base: 50, perKg: 2, perCm: 1, perKm: 0.5 };
export const LIMITS = { minKg: 0.1, maxKg: 50, minCm: 1, maxCm: 200 };
/** Used when no single train links the two stations, so the real distance is unknown. */
export const FALLBACK_KM = 500;

export interface ParcelSize {
  weight: number;
  length: number;
  width: number;
  height: number;
}

export function sizeProblem({ weight, length, width, height }: ParcelSize): string | null {
  if (!(weight >= LIMITS.minKg && weight <= LIMITS.maxKg)) return `Weight must be between ${LIMITS.minKg} and ${LIMITS.maxKg} kg`;
  if (![length, width, height].every(d => d >= LIMITS.minCm && d <= LIMITS.maxCm)) {
    return `Each dimension must be between ${LIMITS.minCm} and ${LIMITS.maxCm} cm`;
  }
  return null;
}

export function priceParcel(size: ParcelSize, knownKm: number | null) {
  const problem = sizeProblem(size);
  if (problem) throw new Error(problem);
  const distance = knownKm && knownKm > 0 ? knownKm : FALLBACK_KM;
  const baseFee = RATES.base;
  const weightFee = Math.round(size.weight * RATES.perKg);
  const dimensionFee = Math.round((size.length + size.width + size.height) * RATES.perCm);
  const distanceFee = Math.round(distance * RATES.perKm);
  return {
    baseFee, weightFee, dimensionFee, distanceFee, distance,
    distanceIsEstimate: distance !== knownKm,
    totalFee: baseFee + weightFee + dimensionFee + distanceFee, // rupees
  };
}
