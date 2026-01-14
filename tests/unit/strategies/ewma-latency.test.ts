import { describe, it, expect, mock } from 'bun:test';
import { EWMALatencyStrategy } from '../../../src/strategies/ewma-latency';
import type { ResolvedTarget } from '../../../src/types';
import type { HealthTracker } from '../../../src/health';

describe('EWMALatencyStrategy', () => {
  const mockTargets: ResolvedTarget[] = [
    { id: 'server1', url: 'http://server1.example.com', weight: 1, metadata: {} },
    { id: 'server2', url: 'http://server2.example.com', weight: 1, metadata: {} },
    { id: 'server3', url: 'http://server3.example.com', weight: 1, metadata: {} },
  ];

  it('should select target with lowest latency', () => {
    const strategy = new EWMALatencyStrategy();
    const mockHealth = {
      getLatencyEWMA: mock((id: string) => {
        if (id === 'server1') return 100;
        if (id === 'server2') return 50;
        if (id === 'server3') return 150;
        return 0;
      }),
    } as unknown as HealthTracker;

    const selected = strategy.select(mockTargets, mockHealth);
    expect(selected.id).toBe('server2');
  });

  it('should prefer new targets (no latency data) to gather metrics', () => {
    const strategy = new EWMALatencyStrategy();
    const mockHealth = {
      getLatencyEWMA: mock((id: string) => {
        if (id === 'server1') return 100;
        if (id === 'server2') return 0; // No data yet
        if (id === 'server3') return 50;
        return 0;
      }),
    } as unknown as HealthTracker;

    const selected = strategy.select(mockTargets, mockHealth);
    expect(selected.id).toBe('server2');
  });

  it('should select first new target when multiple have no data', () => {
    const strategy = new EWMALatencyStrategy();
    const mockHealth = {
      getLatencyEWMA: mock((id: string) => {
        if (id === 'server1') return 100;
        return 0; // server2 and server3 have no data
      }),
    } as unknown as HealthTracker;

    const selected = strategy.select(mockTargets, mockHealth);
    expect(selected.id).toBe('server2');
  });

  it('should throw error for empty targets', () => {
    const strategy = new EWMALatencyStrategy();
    const mockHealth = { getLatencyEWMA: mock(() => 0) } as unknown as HealthTracker;
    expect(() => strategy.select([], mockHealth)).toThrow('No targets available');
  });
});
