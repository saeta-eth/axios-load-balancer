import type { ResolvedTarget } from '../types';
import type { HealthTracker } from '../health';

/**
 * Interface for load-balancing strategies.
 */
export interface Strategy {
  /**
   * Selects a target from the available targets.
   * @param targets - List of targets to choose from
   * @param health - Health tracker for accessing metrics
   * @returns The selected target
   */
  select(targets: ResolvedTarget[], health: HealthTracker): ResolvedTarget;

  /**
   * Optional: Update strategy-specific metrics after a request completes.
   * Used by EWMA latency strategy.
   */
  update?(targetId: string, latencyMs: number): void;
}
