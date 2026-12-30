import type { UserProfile } from './simpleAuth';
import { COLLATERAL } from './rules';

export function collateral(user: UserProfile) {
  const shortfall = Math.max(0, COLLATERAL - user.walletBalance);
  return {
    totalBalance: user.walletBalance + user.lockedAmount, lockedAmount: user.lockedAmount, availableBalance: user.walletBalance,
    minimumRequired: COLLATERAL, canAcceptMore: shortfall === 0, shortfall,
  };
}
