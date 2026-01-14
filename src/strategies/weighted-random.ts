import type { ResolvedTarget } from '../types';
import type { HealthTracker } from '../health';
import type { Strategy } from './types';

/**
 * Weighted random strategy.
 * Random choice proportional to target weight.
 */
export class WeightedRandomStrategy implements Strategy {
  select(targets: ResolvedTarget[], _health: HealthTracker): ResolvedTarget {
    if (targets.length === 0) {
      throw new Error('No targets available for selection');
    }

    // Calculate total weight
    let totalWeight = 0;
    for (const target of targets) {
      totalWeight += target.weight;
    }

    // Generate random value in [0, totalWeight)
    let random = Math.random() * totalWeight;

    // Find the target that corresponds to the random value
    for (const target of targets) {
      random -= target.weight;
      if (random < 0) {
        return target;
      }
    }

    // Fallback (should not happen with valid weights)
    return targets[targets.length - 1]!;
  }
}
