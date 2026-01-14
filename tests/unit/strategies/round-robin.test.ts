import { RoundRobinStrategy } from '../../../src/strategies/round-robin';
import type { ResolvedTarget } from '../../../src/types';
import type { HealthTracker } from '../../../src/health';

describe('RoundRobinStrategy', () => {
  const mockTargets: ResolvedTarget[] = [
    { id: 'server1', url: 'http://server1.example.com', weight: 1, metadata: {} },
    { id: 'server2', url: 'http://server2.example.com', weight: 1, metadata: {} },
    { id: 'server3', url: 'http://server3.example.com', weight: 1, metadata: {} },
  ];

  const mockHealth = {} as HealthTracker;

  it('should cycle through targets in order', () => {
    const strategy = new RoundRobinStrategy();

    expect(strategy.select(mockTargets, mockHealth).id).toBe('server1');
    expect(strategy.select(mockTargets, mockHealth).id).toBe('server2');
    expect(strategy.select(mockTargets, mockHealth).id).toBe('server3');
    expect(strategy.select(mockTargets, mockHealth).id).toBe('server1');
  });

  it('should handle single target', () => {
    const strategy = new RoundRobinStrategy();
    const singleTarget = [mockTargets[0]!];

    expect(strategy.select(singleTarget, mockHealth).id).toBe('server1');
    expect(strategy.select(singleTarget, mockHealth).id).toBe('server1');
  });

  it('should reset index when targets change', () => {
    const strategy = new RoundRobinStrategy();

    // Advance to server2
    strategy.select(mockTargets, mockHealth);
    strategy.select(mockTargets, mockHealth);

    // Now with fewer targets, should wrap around
    const twoTargets = mockTargets.slice(0, 2);
    const selected = strategy.select(twoTargets, mockHealth);
    expect(['server1', 'server2']).toContain(selected.id);
  });

  it('should throw error for empty targets', () => {
    const strategy = new RoundRobinStrategy();
    expect(() => strategy.select([], mockHealth)).toThrow('No targets available');
  });
});
