/**
 * Centralized Fee Calculator Service
 * Single source of truth for all parcel fee calculations
 * 
 * Rules:
 * - Base fee: ₹50
 * - Weight: ₹2 per kg
 * - Dimensions: ₹1 per cm (length + breadth + height)
 * - Distance: ₹0.5 per km
 */

import { getStationDistance } from './stationService';
import { priceParcel, RATES } from './pricing';
import { rupees } from './format';

export interface ParcelDetails {
  weight: number; // in kg
  length: number; // in cm
  breadth: number; // in cm
  height: number; // in cm
  fromStationCode: string;
  toStationCode: string;
}

export interface FeeBreakdown {
  baseFee: number;
  weightFee: number;
  dimensionFee: number;
  distanceFee: number;
  totalFee: number;
  distance: number; // in km
}

export interface DetailedFeeBreakdown extends FeeBreakdown {
  breakdown: {
    label: string;
    value: string;
    amount: number;
  }[];
  estimatedDeliveryHours: number;
}

export class CentralizedFeeCalculator {
  /**
   * Calculate parcel fee with breakdown
   */
  static async calculateFee(parcel: ParcelDetails): Promise<DetailedFeeBreakdown> {
    const known = await getStationDistance(parcel.fromStationCode, parcel.toStationCode);
    const { baseFee, weightFee, dimensionFee, distanceFee, totalFee, distance, distanceIsEstimate } = priceParcel({ ...parcel, width: parcel.breadth }, known);

    // Create detailed breakdown
    const breakdown = [
      {
        label: 'Base handling fee',
        value: 'Fixed charge',
        amount: baseFee
      },
      {
        label: 'Weight fee',
        value: `${parcel.weight} kg × ₹${RATES.perKg}`,
        amount: weightFee
      },
      {
        label: 'Dimension fee',
        value: `${parcel.length + parcel.breadth + parcel.height} cm × ₹${RATES.perCm}`,
        amount: dimensionFee
      },
      {
        label: 'Distance fee',
        value: `${distance} km${distanceIsEstimate ? ' (estimated)' : ''} × ₹${RATES.perKm}`,
        amount: distanceFee
      }
    ];

    // Estimate delivery time (assuming average train speed of 80 km/h + 6 hours handling)
    const estimatedDeliveryHours = Math.round((distance / 80) + 6);

    return {
      baseFee,
      weightFee,
      dimensionFee,
      distanceFee,
      totalFee,
      distance,
      breakdown,
      estimatedDeliveryHours
    };
  }

  /**
   * Quick fee calculation without detailed breakdown
   */
  static async calculateQuickFee(parcel: ParcelDetails): Promise<FeeBreakdown> {
    const detailed = await this.calculateFee(parcel);
    return {
      baseFee: detailed.baseFee,
      weightFee: detailed.weightFee,
      dimensionFee: detailed.dimensionFee,
      distanceFee: detailed.distanceFee,
      totalFee: detailed.totalFee,
      distance: detailed.distance
    };
  }

  /**
   * Format currency for display
   */
  static formatCurrency(amount: number): string {
    return rupees(amount);
  }

  /**
   * Format delivery time for display
   */
  static formatDeliveryTime(hours: number): string {
    if (hours < 24) {
      return `${hours} hours`;
    }
    
    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    
    if (remainingHours === 0) {
      return `${days} day${days > 1 ? 's' : ''}`;
    }
    
    return `${days} day${days > 1 ? 's' : ''} ${remainingHours} hour${remainingHours > 1 ? 's' : ''}`;
  }

  /**
   * Get pricing summary for display
   */
  static getPricingSummary(): string {
    return `Base: ₹${RATES.base} + Weight: ₹${RATES.perKg}/kg + Size: ₹${RATES.perCm}/cm + Distance: ₹${RATES.perKm}/km`;
  }

  /**
   * Check if parcel can be calculated (has all required fields)
   */
  static canCalculate(parcel: Partial<ParcelDetails>): boolean {
    return !!(
      parcel.weight && 
      parcel.length && 
      parcel.breadth && 
      parcel.height && 
      parcel.fromStationCode && 
      parcel.toStationCode &&
      parcel.fromStationCode !== parcel.toStationCode
    );
  }
}

// Export for backwards compatibility and ease of use
export const calculateParcelFee = CentralizedFeeCalculator.calculateFee.bind(CentralizedFeeCalculator);
export const calculateQuickFee = CentralizedFeeCalculator.calculateQuickFee.bind(CentralizedFeeCalculator);
export const formatCurrency = CentralizedFeeCalculator.formatCurrency.bind(CentralizedFeeCalculator);
export const formatDeliveryTime = CentralizedFeeCalculator.formatDeliveryTime.bind(CentralizedFeeCalculator);
export const canCalculateFee = CentralizedFeeCalculator.canCalculate.bind(CentralizedFeeCalculator);

export default CentralizedFeeCalculator;