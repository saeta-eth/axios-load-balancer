import type { ResolvedTarget } from '../types';
import type { HealthTracker } from '../health';
import type { Strategy } from './types';

/**
 * EWMA latency strategy.
 * Selects the target with the lowest exponentially-weighted moving average latency.
 * New targets (no latency data) are preferred to gather initial metrics.
 */
export class EWMALatencyStrategy implements Strategy {
  select(targets: ResolvedTarget[], health: HealthTracker): ResolvedTarget {
    if (targets.length === 0) {
      throw new Error('No targets available for selection');
    }

    // First, check for targets with no latency data (prefer these to gather metrics)
    const newTarget = targets.find(t => health.getLatencyEWMA(t.id) === 0);
    if (newTarget) {
      return newTarget;
    }

    // Otherwise, select the target with lowest latency
    let minLatency = Infinity;
    let selected = targets[0]!;

    for (const target of targets) {
      const latency = health.getLatencyEWMA(target.id);
      if (latency < minLatency) {
        minLatency = latency;
        selected = target;
      }
    }

    return selected;
  }
}
