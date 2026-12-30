import { useState, useCallback } from 'react';
import CentralizedFeeCalculator, { 
  DetailedFeeBreakdown, 
  ParcelDetails 
} from '@/lib/centralizedFeeCalculator';

interface UseFeeCalculationResult {
  result: DetailedFeeBreakdown | null;
  isCalculating: boolean;
  error: string | null;
  lastCalculatedAt: Date | null;
  calculateFee: (input: ParcelDetails) => Promise<DetailedFeeBreakdown>;
  clearCalculation: () => void;
  canCalculate: (input: Partial<ParcelDetails>) => boolean;
}

export function useFeeCalculation(): UseFeeCalculationResult {
  const [result, setResult] = useState<DetailedFeeBreakdown | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCalculatedAt, setLastCalculatedAt] = useState<Date | null>(null);

  const calculateFee = useCallback(async (input: ParcelDetails): Promise<DetailedFeeBreakdown> => {
    setIsCalculating(true);
    setError(null);

    try {
      // Validate input before calculation
      if (!input.fromStationCode || !input.toStationCode) {
        throw new Error('Both pickup and destination stations are required');
      }

      if (!input.weight || input.weight <= 0) {
        throw new Error('Valid parcel weight is required');
      }

      const feeResult = await CentralizedFeeCalculator.calculateFee(input);
      
      setResult(feeResult);
      setLastCalculatedAt(new Date());
      
      return feeResult;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to calculate fee';
      setError(errorMessage);
      setResult(null);
      throw error;
    } finally {
      setIsCalculating(false);
    }
  }, []);

  const clearCalculation = useCallback(() => {
    setResult(null);
    setError(null);
    setLastCalculatedAt(null);
  }, []);

  const canCalculate = useCallback((input: Partial<ParcelDetails>) => {
    return CentralizedFeeCalculator.canCalculate(input);
  }, []);

  return {
    result,
    isCalculating,
    error,
    lastCalculatedAt,
    calculateFee,
    clearCalculation,
    canCalculate
  };
}

export default useFeeCalculation;