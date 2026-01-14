import type { ResolvedTarget } from '../types';
import type { HealthTracker } from '../health';
import type { Strategy } from './types';

/**
 * Least requests strategy.
 * Selects the target with the fewest in-flight requests.
 */
export class LeastRequestsStrategy implements Strategy {
  select(targets: ResolvedTarget[], health: HealthTracker): ResolvedTarget {
    if (targets.length === 0) {
      throw new Error('No targets available for selection');
    }

    let minInFlight = Infinity;
    let selected = targets[0]!;

    for (const target of targets) {
      const inFlight = health.getInFlight(target.id);
      if (inFlight < minInFlight) {
        minInFlight = inFlight;
        selected = target;
      }
    }

    return selected;
  }
}
