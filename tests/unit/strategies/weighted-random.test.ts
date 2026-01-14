import { WeightedRandomStrategy } from '../../../src/strategies/weighted-random';
import type { ResolvedTarget } from '../../../src/types';
import type { HealthTracker } from '../../../src/health';

describe('WeightedRandomStrategy', () => {
  const mockHealth = {} as HealthTracker;

  it('should respect weights in distribution', () => {
    const strategy = new WeightedRandomStrategy();
    const targets: ResolvedTarget[] = [
      { id: 'heavy', url: 'http://heavy.example.com', weight: 9, metadata: {} },
      { id: 'light', url: 'http://light.example.com', weight: 1, metadata: {} },
    ];

    const counts = { heavy: 0, light: 0 };
    const iterations = 10000;

    for (let i = 0; i < iterations; i++) {
      const selected = strategy.select(targets, mockHealth);
      counts[selected.id as keyof typeof counts]++;
    }

    // Heavy should be selected roughly 90% of the time
    const heavyRatio = counts.heavy / iterations;
    expect(heavyRatio).toBeGreaterThan(0.85);
    expect(heavyRatio).toBeLessThan(0.95);
  });

  it('should handle equal weights', () => {
    const strategy = new WeightedRandomStrategy();
    const targets: ResolvedTarget[] = [
      { id: 'server1', url: 'http://server1.example.com', weight: 1, metadata: {} },
      { id: 'server2', url: 'http://server2.example.com', weight: 1, metadata: {} },
    ];

    const counts = { server1: 0, server2: 0 };
    const iterations = 10000;

    for (let i = 0; i < iterations; i++) {
      const selected = strategy.select(targets, mockHealth);
      counts[selected.id as keyof typeof counts]++;
    }

    // Should be roughly 50/50
    const ratio = counts.server1 / iterations;
    expect(ratio).toBeGreaterThan(0.45);
    expect(ratio).toBeLessThan(0.55);
  });

  it('should throw error for empty targets', () => {
    const strategy = new WeightedRandomStrategy();
    expect(() => strategy.select([], mockHealth)).toThrow('No targets available');
  });
});
