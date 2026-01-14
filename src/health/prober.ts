import type { HealthConfig, LoggerFn } from '../types';

/**
 * Callback when a probe should be sent.
 */
export type ProbeCallback = (targetId: string) => void;

/**
 * Manages probe timers for cooling targets.
 * When a target enters cooling state, schedules periodic probes.
 */
export class ProbeScheduler {
  private timers: Map<string, ReturnType<typeof setInterval>> = new Map();
  private probeEligible: Set<string> = new Set();
  private readonly probeIntervalMs: number;
  private readonly log: LoggerFn;

  constructor(
    healthConfig: Required<HealthConfig>,
    log: LoggerFn
  ) {
    this.probeIntervalMs = healthConfig.probeIntervalMs;
    this.log = log;
  }

  /**
   * Starts probe scheduling for a target entering cooling state.
   */
  startProbing(targetId: string): void {
    // Clear any existing timer
    this.stopProbing(targetId);

    this.log(`Starting probe schedule for target: ${targetId}`);

    // Schedule periodic eligibility
    const timer = setInterval(() => {
      this.probeEligible.add(targetId);
      this.log(`Target ${targetId} is eligible for probe`);
    }, this.probeIntervalMs);

    this.timers.set(targetId, timer);

    // Make immediately eligible for first probe after entering cooling
    this.probeEligible.add(targetId);
  }

  /**
   * Stops probe scheduling for a target.
   * Called when target becomes healthy or fully unhealthy.
   */
  stopProbing(targetId: string): void {
    const timer = this.timers.get(targetId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(targetId);
      this.probeEligible.delete(targetId);
      this.log(`Stopped probe schedule for target: ${targetId}`);
    }
  }

  /**
   * Checks if a target is eligible for a probe request.
   * Consumes the eligibility (can only probe once per interval).
   */
  shouldProbe(targetId: string): boolean {
    if (this.probeEligible.has(targetId)) {
      this.probeEligible.delete(targetId);
      return true;
    }
    return false;
  }

  /**
   * Checks if a target is currently being probed (has active timer).
   */
  isProbing(targetId: string): boolean {
    return this.timers.has(targetId);
  }

  /**
   * Cleanup all timers.
   */
  destroy(): void {
    for (const timer of this.timers.values()) {
      clearInterval(timer);
    }
    this.timers.clear();
    this.probeEligible.clear();
  }
}
