import type { ResolvedTarget } from '../types';
import type { HealthTracker } from '../health';
import type { Strategy } from './types';

/**
 * Round-robin strategy.
 * Cycles deterministically through targets.
 */
export class RoundRobinStrategy implements Strategy {
  private index = 0;

  select(targets: ResolvedTarget[], _health: HealthTracker): ResolvedTarget {
    if (targets.length === 0) {
      throw new Error('No targets available for selection');
    }

    // Use modulo to handle array length changes gracefully
    const targetIndex = this.index % targets.length;
    this.index = targetIndex + 1;

    return targets[targetIndex]!;
  }
}
