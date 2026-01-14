import { describe, it, expect, afterEach } from 'bun:test';
import { HealthTracker } from '../../../src/health';
import { resolveConfig } from '../../../src/config';
import type { ResolvedTarget, ResolvedConfig } from '../../../src/types';

describe('HealthTracker', () => {
  const mockTargets: ResolvedTarget[] = [
    { id: 'server1', url: 'http://server1.example.com', weight: 1, metadata: {} },
    { id: 'server2', url: 'http://server2.example.com', weight: 1, metadata: {} },
  ];

  const createConfig = (overrides = {}): ResolvedConfig => {
    return resolveConfig({
      targets: mockTargets.map((t) => t.url),
      ...overrides,
    });
  };

  const noopLogger = () => {};

  describe('initial state', () => {
    it('should initialize all targets as healthy', () => {
      const config = createConfig();
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      const statuses = tracker.getAllStatuses();
      expect(statuses).toHaveLength(2);
      expect(statuses[0]!.healthy).toBe(true);
      expect(statuses[1]!.healthy).toBe(true);

      tracker.destroy();
    });

    it('should start with zero in-flight and failures', () => {
      const config = createConfig();
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      const statuses = tracker.getAllStatuses();
      expect(statuses[0]!.inFlight).toBe(0);
      expect(statuses[0]!.failures).toBe(0);
      expect(statuses[0]!.successes).toBe(0);

      tracker.destroy();
    });
  });

  describe('in-flight tracking', () => {
    it('should increment and decrement in-flight count', () => {
      const config = createConfig();
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      tracker.incrementInFlight('server1');
      expect(tracker.getInFlight('server1')).toBe(1);

      tracker.incrementInFlight('server1');
      expect(tracker.getInFlight('server1')).toBe(2);

      tracker.decrementInFlight('server1');
      expect(tracker.getInFlight('server1')).toBe(1);

      tracker.destroy();
    });

    it('should not go below zero', () => {
      const config = createConfig();
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      tracker.decrementInFlight('server1');
      expect(tracker.getInFlight('server1')).toBe(0);

      tracker.destroy();
    });
  });

  describe('success recording', () => {
    it('should update EWMA latency', () => {
      const config = createConfig();
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      tracker.recordSuccess('server1', 100);
      expect(tracker.getLatencyEWMA('server1')).toBe(100);

      // With decay of 0.2: new = 0.2 * 50 + 0.8 * 100 = 90
      tracker.recordSuccess('server1', 50);
      expect(tracker.getLatencyEWMA('server1')).toBe(90);

      tracker.destroy();
    });

    it('should reset failure count on success', () => {
      const config = createConfig();
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      tracker.recordFailure('server1');
      tracker.recordFailure('server1');

      const healthBefore = tracker.getHealth('server1');
      expect(healthBefore!.consecutiveFailures).toBe(2);

      tracker.recordSuccess('server1', 100);

      const healthAfter = tracker.getHealth('server1');
      expect(healthAfter!.consecutiveFailures).toBe(0);

      tracker.destroy();
    });
  });

  describe('failure recording', () => {
    it('should increment consecutive failures', () => {
      const config = createConfig();
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      tracker.recordFailure('server1');
      expect(tracker.getHealth('server1')!.consecutiveFailures).toBe(1);

      tracker.recordFailure('server1');
      expect(tracker.getHealth('server1')!.consecutiveFailures).toBe(2);

      tracker.destroy();
    });

    it('should transition to unhealthy after threshold', () => {
      const config = createConfig({ health: { failureThreshold: 2 } });
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      tracker.recordFailure('server1');
      expect(tracker.getHealth('server1')!.state).toBe('healthy');

      tracker.recordFailure('server1');
      expect(tracker.getHealth('server1')!.state).toBe('unhealthy');

      tracker.destroy();
    });
  });

  describe('target selection', () => {
    it('should return all targets when health disabled', () => {
      const config = createConfig({ health: { enabled: false } });
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      // Make one target unhealthy
      tracker.recordFailure('server1');
      tracker.recordFailure('server1');
      tracker.recordFailure('server1');

      const selectable = tracker.getSelectableTargets();
      expect(selectable).toHaveLength(2);

      tracker.destroy();
    });

    it('should exclude unhealthy targets', () => {
      const config = createConfig({ health: { failureThreshold: 2 } });
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      tracker.recordFailure('server1');
      tracker.recordFailure('server1');

      const selectable = tracker.getSelectableTargets();
      expect(selectable).toHaveLength(1);
      expect(selectable[0]!.id).toBe('server2');

      tracker.destroy();
    });

    it('should return all targets in fail-open mode', () => {
      const config = createConfig({ health: { failureThreshold: 2 } });
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      // Make both unhealthy
      tracker.recordFailure('server1');
      tracker.recordFailure('server1');
      tracker.recordFailure('server2');
      tracker.recordFailure('server2');

      expect(tracker.hasHealthyTargets()).toBe(false);
      expect(tracker.getAllTargets()).toHaveLength(2);

      tracker.destroy();
    });
  });

  describe('reset', () => {
    it('should reset specific target health', () => {
      const config = createConfig({ health: { failureThreshold: 2 } });
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      tracker.recordFailure('server1');
      tracker.recordFailure('server1');
      expect(tracker.getHealth('server1')!.state).toBe('unhealthy');

      tracker.reset('server1');
      expect(tracker.getHealth('server1')!.state).toBe('healthy');
      expect(tracker.getHealth('server1')!.consecutiveFailures).toBe(0);

      tracker.destroy();
    });

    it('should reset all targets', () => {
      const config = createConfig({ health: { failureThreshold: 2 } });
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      tracker.recordFailure('server1');
      tracker.recordFailure('server1');
      tracker.recordFailure('server2');
      tracker.recordFailure('server2');

      tracker.reset();

      expect(tracker.getHealth('server1')!.state).toBe('healthy');
      expect(tracker.getHealth('server2')!.state).toBe('healthy');

      tracker.destroy();
    });

    it('should preserve in-flight count on reset', () => {
      const config = createConfig();
      const tracker = new HealthTracker(mockTargets, config, noopLogger);

      tracker.incrementInFlight('server1');
      tracker.incrementInFlight('server1');
      tracker.recordFailure('server1');

      tracker.reset('server1');

      expect(tracker.getInFlight('server1')).toBe(2);

      tracker.destroy();
    });
  });
});
