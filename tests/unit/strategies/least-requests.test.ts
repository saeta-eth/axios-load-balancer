import { describe, it, expect, mock } from 'bun:test';
import { LeastRequestsStrategy } from '../../../src/strategies/least-requests';
import type { ResolvedTarget } from '../../../src/types';
import type { HealthTracker } from '../../../src/health';

describe('LeastRequestsStrategy', () => {
  const mockTargets: ResolvedTarget[] = [
    { id: 'server1', url: 'http://server1.example.com', weight: 1, metadata: {} },
    { id: 'server2', url: 'http://server2.example.com', weight: 1, metadata: {} },
    { id: 'server3', url: 'http://server3.example.com', weight: 1, metadata: {} },
  ];

  it('should select target with lowest in-flight count', () => {
    const strategy = new LeastRequestsStrategy();
    const mockHealth = {
      getInFlight: mock((id: string) => {
        if (id === 'server1') return 5;
        if (id === 'server2') return 2;
        if (id === 'server3') return 8;
        return 0;
      }),
    } as unknown as HealthTracker;

    const selected = strategy.select(mockTargets, mockHealth);
    expect(selected.id).toBe('server2');
  });

  it('should select first target when all have equal in-flight', () => {
    const strategy = new LeastRequestsStrategy();
    const mockHealth = {
      getInFlight: mock(() => 3),
    } as unknown as HealthTracker;

    const selected = strategy.select(mockTargets, mockHealth);
    expect(selected.id).toBe('server1');
  });

  it('should prefer target with zero in-flight', () => {
    const strategy = new LeastRequestsStrategy();
    const mockHealth = {
      getInFlight: mock((id: string) => {
        if (id === 'server3') return 0;
        return 5;
      }),
    } as unknown as HealthTracker;

    const selected = strategy.select(mockTargets, mockHealth);
    expect(selected.id).toBe('server3');
  });

  it('should throw error for empty targets', () => {
    const strategy = new LeastRequestsStrategy();
    const mockHealth = { getInFlight: mock(() => 0) } as unknown as HealthTracker;
    expect(() => strategy.select([], mockHealth)).toThrow('No targets available');
  });
});
