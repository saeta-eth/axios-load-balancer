import type { ResolvedTarget, ResolvedConfig, TargetStatus, LoggerFn } from '../types';
import type { TargetHealth, HealthState } from './types';
import { createInitialHealth } from './types';
import { ProbeScheduler } from './prober';

/**
 * Tracks health state for all targets.
 * Manages state transitions and exposes target selection helpers.
 */
export class HealthTracker {
  private readonly healthMap: Map<string, TargetHealth> = new Map();
  private readonly targetMap: Map<string, ResolvedTarget> = new Map();
  private readonly config: ResolvedConfig;
  private readonly prober: ProbeScheduler;
  private readonly log: LoggerFn;

  constructor(targets: ResolvedTarget[], config: ResolvedConfig, log: LoggerFn) {
    this.config = config;
    this.log = log;
    this.prober = new ProbeScheduler(config.health, log);

    for (const target of targets) {
      this.healthMap.set(target.id, createInitialHealth());
      this.targetMap.set(target.id, target);
    }
  }

  /**
   * Gets all targets that are eligible for selection.
   * Includes healthy targets and cooling targets that are eligible for probe.
   */
  getSelectableTargets(): ResolvedTarget[] {
    if (!this.config.health.enabled) {
      return Array.from(this.targetMap.values());
    }

    const selectable: ResolvedTarget[] = [];

    for (const [id, health] of this.healthMap) {
      const target = this.targetMap.get(id);
      if (!target) continue;

      if (health.state === 'healthy') {
        selectable.push(target);
      } else if (health.state === 'cooling' && this.prober.shouldProbe(id)) {
        // Cooling target eligible for probe
        this.log(`Selecting cooling target ${id} for probe`);
        selectable.push(target);
      }
    }

    return selectable;
  }

  /**
   * Gets all healthy targets (not cooling, not unhealthy).
   */
  getHealthyTargets(): ResolvedTarget[] {
    if (!this.config.health.enabled) {
      return Array.from(this.targetMap.values());
    }

    const healthy: ResolvedTarget[] = [];

    for (const [id, health] of this.healthMap) {
      if (health.state === 'healthy') {
        const target = this.targetMap.get(id);
        if (target) healthy.push(target);
      }
    }

    return healthy;
  }

  /**
   * Gets all targets regardless of health state.
   * Used for fail-open mode.
   */
  getAllTargets(): ResolvedTarget[] {
    return Array.from(this.targetMap.values());
  }

  /**
   * Records a successful request to a target.
   */
  recordSuccess(targetId: string, latencyMs: number): void {
    const health = this.healthMap.get(targetId);
    if (!health) return;

    // Update EWMA latency
    if (health.latencyEWMA === 0) {
      health.latencyEWMA = latencyMs;
    } else {
      const decay = this.config.health.ewmaDecay;
      health.latencyEWMA = decay * latencyMs + (1 - decay) * health.latencyEWMA;
    }

    // Reset failure count
    health.consecutiveFailures = 0;
    health.consecutiveSuccesses++;

    // Handle state transitions
    if (health.state === 'cooling') {
      if (health.consecutiveSuccesses >= this.config.health.successThreshold) {
        this.transitionTo(targetId, health, 'healthy');
      }
    }
  }

  /**
   * Records a failed request to a target.
   */
  recordFailure(targetId: string): void {
    const health = this.healthMap.get(targetId);
    if (!health) return;

    if (!this.config.health.enabled) return;

    health.consecutiveSuccesses = 0;
    health.consecutiveFailures++;
    health.lastFailureTimestamp = Date.now();

    // Handle state transitions
    if (health.state === 'healthy') {
      if (health.consecutiveFailures >= this.config.health.failureThreshold) {
        this.transitionTo(targetId, health, 'unhealthy');
      }
    } else if (health.state === 'cooling') {
      // Failed probe - restart cooling timer
      this.log(`Probe failed for ${targetId}, restarting cooldown`);
      health.consecutiveSuccesses = 0;
      this.prober.startProbing(targetId);
    }
  }

  /**
   * Transitions a target to a new health state.
   */
  private transitionTo(targetId: string, health: TargetHealth, newState: HealthState): void {
    const oldState = health.state;
    health.state = newState;

    this.log(`Target ${targetId} transitioned: ${oldState} -> ${newState}`);

    if (newState === 'unhealthy') {
      // Start cooldown timer
      setTimeout(() => {
        const currentHealth = this.healthMap.get(targetId);
        if (currentHealth && currentHealth.state === 'unhealthy') {
          this.transitionTo(targetId, currentHealth, 'cooling');
        }
      }, this.config.health.coolDownMs);
    } else if (newState === 'cooling') {
      // Start probe scheduling
      health.consecutiveSuccesses = 0;
      this.prober.startProbing(targetId);
    } else if (newState === 'healthy') {
      // Stop probing
      this.prober.stopProbing(targetId);
      health.consecutiveSuccesses = 0;
      health.consecutiveFailures = 0;
    }
  }

  /**
   * Increments the in-flight counter for a target.
   */
  incrementInFlight(targetId: string): void {
    const health = this.healthMap.get(targetId);
    if (health) {
      health.inFlight++;
    }
  }

  /**
   * Decrements the in-flight counter for a target.
   */
  decrementInFlight(targetId: string): void {
    const health = this.healthMap.get(targetId);
    if (health && health.inFlight > 0) {
      health.inFlight--;
    }
  }

  /**
   * Gets the in-flight count for a target.
   */
  getInFlight(targetId: string): number {
    return this.healthMap.get(targetId)?.inFlight ?? 0;
  }

  /**
   * Gets the EWMA latency for a target.
   */
  getLatencyEWMA(targetId: string): number {
    return this.healthMap.get(targetId)?.latencyEWMA ?? 0;
  }

  /**
   * Gets the health state for a target.
   */
  getHealth(targetId: string): TargetHealth | undefined {
    return this.healthMap.get(targetId);
  }

  /**
   * Gets status for all targets (for observability).
   */
  getAllStatuses(): TargetStatus[] {
    const statuses: TargetStatus[] = [];

    for (const [id, health] of this.healthMap) {
      const target = this.targetMap.get(id);
      if (!target) continue;

      statuses.push({
        id,
        url: target.url,
        healthy: health.state === 'healthy',
        inFlight: health.inFlight,
        latencyEWMA: health.latencyEWMA > 0 ? health.latencyEWMA : undefined,
        failures: health.consecutiveFailures,
        successes: health.consecutiveSuccesses,
      });
    }

    return statuses;
  }

  /**
   * Resets health state for a target or all targets.
   */
  reset(targetId?: string): void {
    if (targetId) {
      const health = this.healthMap.get(targetId);
      if (health) {
        this.prober.stopProbing(targetId);
        this.healthMap.set(targetId, {
          ...createInitialHealth(),
          inFlight: health.inFlight, // Preserve in-flight count
        });
      }
    } else {
      // Reset all
      for (const id of this.healthMap.keys()) {
        this.reset(id);
      }
    }
  }

  /**
   * Checks if any targets are healthy.
   */
  hasHealthyTargets(): boolean {
    return this.getHealthyTargets().length > 0;
  }

  /**
   * Cleanup resources.
   */
  destroy(): void {
    this.prober.destroy();
  }
}

export { createInitialHealth } from './types';
export type { HealthState, TargetHealth } from './types';
