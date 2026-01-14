import { resolveConfig, isSingleTarget } from '../../src/config';
import type { LoadBalancerConfig } from '../../src/types';

describe('resolveConfig', () => {
  const validConfig: LoadBalancerConfig = {
    targets: ['http://server1.example.com', 'http://server2.example.com'],
  };

  describe('target validation', () => {
    it('should throw error for empty targets', () => {
      expect(() => resolveConfig({ targets: [] })).toThrow('At least one target is required');
    });

    it('should throw error for duplicate URLs', () => {
      // Note: Duplicate URLs generate duplicate IDs, so ID check triggers first
      expect(() =>
        resolveConfig({
          targets: ['http://server1.example.com', 'http://server1.example.com'],
        })
      ).toThrow('Duplicate target ID');
    });

    it('should throw error for duplicate IDs', () => {
      expect(() =>
        resolveConfig({
          targets: [
            { id: 'server1', url: 'http://server1.example.com' },
            { id: 'server1', url: 'http://server2.example.com' },
          ],
        })
      ).toThrow('Duplicate target ID');
    });

    it('should throw error for invalid URL', () => {
      expect(() => resolveConfig({ targets: ['not-a-valid-url'] })).toThrow('Invalid URL');
    });

    it('should throw error for target without URL', () => {
      expect(() => resolveConfig({ targets: [{ url: '' }] })).toThrow('Target must have a URL');
    });

    it('should throw error for non-positive weight', () => {
      expect(() =>
        resolveConfig({
          targets: [{ url: 'http://server1.example.com', weight: 0 }],
        })
      ).toThrow('weight must be positive');
    });
  });

  describe('defaults', () => {
    it('should apply default strategy', () => {
      const resolved = resolveConfig(validConfig);
      expect(resolved.strategy).toBe('round-robin');
    });

    it('should apply default health config', () => {
      const resolved = resolveConfig(validConfig);
      expect(resolved.health).toEqual({
        enabled: true,
        failureThreshold: 3,
        successThreshold: 2,
        coolDownMs: 30_000,
        timeoutMs: 5_000,
        ewmaDecay: 0.2,
        probeIntervalMs: 10_000,
      });
    });

    it('should apply default retry config', () => {
      const resolved = resolveConfig(validConfig);
      expect(resolved.retry).toEqual({
        enabled: false,
        maxRetries: 2,
        retryOn: ['network', 'timeout', '5xx'],
        backoffMs: 1000,
      });
    });

    it('should apply default urlMode', () => {
      const resolved = resolveConfig(validConfig);
      expect(resolved.urlMode).toBe('baseURL');
    });

    it('should apply default debug', () => {
      const resolved = resolveConfig(validConfig);
      expect(resolved.debug).toBe(false);
    });
  });

  describe('target resolution', () => {
    it('should resolve string targets', () => {
      const resolved = resolveConfig(validConfig);
      expect(resolved.targets[0]).toMatchObject({
        url: 'http://server1.example.com',
        weight: 1,
        metadata: {},
      });
      expect(resolved.targets[0]!.id).toBeDefined();
    });

    it('should preserve custom IDs', () => {
      const resolved = resolveConfig({
        targets: [{ id: 'custom-id', url: 'http://server1.example.com' }],
      });
      expect(resolved.targets[0]!.id).toBe('custom-id');
    });

    it('should preserve custom weights', () => {
      const resolved = resolveConfig({
        targets: [{ url: 'http://server1.example.com', weight: 5 }],
      });
      expect(resolved.targets[0]!.weight).toBe(5);
    });

    it('should preserve metadata', () => {
      const resolved = resolveConfig({
        targets: [{ url: 'http://server1.example.com', metadata: { region: 'us-east' } }],
      });
      expect(resolved.targets[0]!.metadata).toEqual({ region: 'us-east' });
    });
  });

  describe('config validation', () => {
    it('should throw for invalid strategy', () => {
      expect(() =>
        resolveConfig({
          ...validConfig,
          strategy: 'invalid' as any,
        })
      ).toThrow('Invalid strategy');
    });

    it('should throw for failureThreshold < 1', () => {
      expect(() =>
        resolveConfig({
          ...validConfig,
          health: { failureThreshold: 0 },
        })
      ).toThrow('failureThreshold must be at least 1');
    });

    it('should throw for invalid ewmaDecay', () => {
      expect(() =>
        resolveConfig({
          ...validConfig,
          health: { ewmaDecay: 0 },
        })
      ).toThrow('ewmaDecay must be between 0 (exclusive) and 1 (inclusive)');

      expect(() =>
        resolveConfig({
          ...validConfig,
          health: { ewmaDecay: 1.5 },
        })
      ).toThrow('ewmaDecay must be between 0 (exclusive) and 1 (inclusive)');
    });

    it('should throw for negative maxRetries', () => {
      expect(() =>
        resolveConfig({
          ...validConfig,
          retry: { maxRetries: -1 },
        })
      ).toThrow('maxRetries must be non-negative');
    });
  });
});

describe('isSingleTarget', () => {
  it('should return true for single target', () => {
    const resolved = resolveConfig({ targets: ['http://server1.example.com'] });
    expect(isSingleTarget(resolved)).toBe(true);
  });

  it('should return false for multiple targets', () => {
    const resolved = resolveConfig({
      targets: ['http://server1.example.com', 'http://server2.example.com'],
    });
    expect(isSingleTarget(resolved)).toBe(false);
  });
});
