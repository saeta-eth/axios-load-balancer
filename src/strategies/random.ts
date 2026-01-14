import type { ResolvedTarget } from '../types';
import type { HealthTracker } from '../health';
import type { Strategy } from './types';

/**
 * Random strategy.
 * Uniform random choice among targets.
 */
export class RandomStrategy implements Strategy {
  select(targets: ResolvedTarget[], _health: HealthTracker): ResolvedTarget {
    if (targets.length === 0) {
      throw new Error('No targets available for selection');
    }

    const index = Math.floor(Math.random() * targets.length);
    return targets[index]!;
  }
}
