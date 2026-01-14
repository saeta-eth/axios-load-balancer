import type { BalancingStrategy } from '../types';
import type { Strategy } from './types';
import { RoundRobinStrategy } from './round-robin';
import { RandomStrategy } from './random';
import { WeightedRandomStrategy } from './weighted-random';
import { LeastRequestsStrategy } from './least-requests';
import { EWMALatencyStrategy } from './ewma-latency';

export type { Strategy } from './types';

/**
 * Creates a strategy instance by name.
 */
export function createStrategy(name: BalancingStrategy): Strategy {
  switch (name) {
    case 'round-robin':
      return new RoundRobinStrategy();
    case 'random':
      return new RandomStrategy();
    case 'weighted-random':
      return new WeightedRandomStrategy();
    case 'least-requests':
      return new LeastRequestsStrategy();
    case 'ewma-latency':
      return new EWMALatencyStrategy();
    default: {
      // TypeScript exhaustiveness check
      const _exhaustive: never = name;
      throw new Error(`Unknown strategy: ${_exhaustive}`);
    }
  }
}

export {
  RoundRobinStrategy,
  RandomStrategy,
  WeightedRandomStrategy,
  LeastRequestsStrategy,
  EWMALatencyStrategy,
};
