/**
 * Health state of a target.
 */
export type HealthState = 'healthy' | 'unhealthy' | 'cooling';

/**
 * Internal health tracking data for a target.
 */
export interface TargetHealth {
  state: HealthState;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  lastFailureTimestamp: number | null;
  inFlight: number;
  latencyEWMA: number;
}

/**
 * Initial health state for a new target.
 */
export function createInitialHealth(): TargetHealth {
  return {
    state: 'healthy',
    consecutiveFailures: 0,
    consecutiveSuccesses: 0,
    lastFailureTimestamp: null,
    inFlight: 0,
    latencyEWMA: 0,
  };
}
