import axios, { AxiosError } from 'axios';
import { attachLoadBalancer } from '../../src';

// Mock adapter for controlled responses
function createMockAdapter(responses: Map<string, { status: number; data?: unknown; error?: boolean }>) {
  return (config: { baseURL?: string; url?: string }) => {
    const url = config.baseURL || config.url || '';

    for (const [pattern, response] of responses) {
      if (url.includes(pattern)) {
        if (response.error) {
          const error = new AxiosError(
            'Network Error',
            'ECONNREFUSED',
            config as any,
            null,
            undefined
          );
          return Promise.reject(error);
        }
        return Promise.resolve({
          status: response.status,
          statusText: 'OK',
          data: response.data,
          headers: {},
          config,
        });
      }
    }

    return Promise.resolve({
      status: 200,
      statusText: 'OK',
      data: { ok: true },
      headers: {},
      config,
    });
  };
}

describe('attachLoadBalancer', () => {
  describe('basic functionality', () => {
    it('should attach and detach without error', () => {
      const client = axios.create();
      const handle = attachLoadBalancer(client, {
        targets: ['http://server1.example.com', 'http://server2.example.com'],
      });

      expect(handle.getStrategy()).toBe('round-robin');
      expect(handle.getTargets()).toHaveLength(2);

      handle.detach();
    });

    it('should be idempotent on detach', () => {
      const client = axios.create();
      const handle = attachLoadBalancer(client, {
        targets: ['http://server1.example.com'],
      });

      handle.detach();
      handle.detach(); // Should not throw
    });
  });

  describe('single target mode', () => {
    it('should skip balancing for single target', async () => {
      const client = axios.create({
        adapter: createMockAdapter(new Map()) as any,
      });

      const handle = attachLoadBalancer(client, {
        targets: ['http://server1.example.com'],
      });

      const response = await client.get('/api/test');
      expect(response.status).toBe(200);

      const targets = handle.getTargets();
      expect(targets).toHaveLength(1);
      expect(targets[0]!.healthy).toBe(true);

      handle.detach();
    });
  });

  describe('round-robin distribution', () => {
    it('should distribute requests across targets', async () => {
      const requestedUrls: string[] = [];

      const client = axios.create({
        adapter: ((config: any) => {
          requestedUrls.push(config.baseURL || '');
          return Promise.resolve({
            status: 200,
            statusText: 'OK',
            data: {},
            headers: {},
            config,
          });
        }) as any,
      });

      const handle = attachLoadBalancer(client, {
        targets: ['http://server1.example.com', 'http://server2.example.com'],
        strategy: 'round-robin',
      });

      await client.get('/api/test');
      await client.get('/api/test');
      await client.get('/api/test');
      await client.get('/api/test');

      expect(requestedUrls).toEqual([
        'http://server1.example.com',
        'http://server2.example.com',
        'http://server1.example.com',
        'http://server2.example.com',
      ]);

      handle.detach();
    });
  });

  describe('URL rewriting', () => {
    it('should rewrite baseURL by default', async () => {
      let capturedConfig: any;

      const client = axios.create({
        adapter: ((config: any) => {
          capturedConfig = config;
          return Promise.resolve({
            status: 200,
            statusText: 'OK',
            data: {},
            headers: {},
            config,
          });
        }) as any,
      });

      const handle = attachLoadBalancer(client, {
        targets: ['http://server1.example.com'],
      });

      await client.get('/api/users');

      expect(capturedConfig.baseURL).toBe('http://server1.example.com');
      expect(capturedConfig.url).toBe('/api/users');

      handle.detach();
    });

    it('should rewrite absolute URL when urlMode is absolute', async () => {
      let capturedConfig: any;

      const client = axios.create({
        adapter: ((config: any) => {
          capturedConfig = config;
          return Promise.resolve({
            status: 200,
            statusText: 'OK',
            data: {},
            headers: {},
            config,
          });
        }) as any,
      });

      const handle = attachLoadBalancer(client, {
        targets: ['http://server1.example.com'],
        urlMode: 'absolute',
      });

      await client.get('/api/users');

      expect(capturedConfig.url).toBe('http://server1.example.com/api/users');
      expect(capturedConfig.baseURL).toBeUndefined();

      handle.detach();
    });
  });

  describe('metadata injection', () => {
    it('should inject metadata when metadataKey is set', async () => {
      let capturedConfig: any;

      const client = axios.create({
        adapter: ((config: any) => {
          capturedConfig = config;
          return Promise.resolve({
            status: 200,
            statusText: 'OK',
            data: {},
            headers: {},
            config,
          });
        }) as any,
      });

      const handle = attachLoadBalancer(client, {
        targets: ['http://server1.example.com'],
        metadataKey: '_lb',
      });

      await client.get('/api/test');

      expect(capturedConfig._lb).toBeDefined();
      expect(capturedConfig._lb.targetUrl).toBe('http://server1.example.com');
      expect(capturedConfig._lb.attempt).toBe(1);
      expect(capturedConfig._lb.strategy).toBe('round-robin');

      handle.detach();
    });
  });

  describe('health tracking', () => {
    it('should mark target unhealthy after failures', async () => {
      // Both servers fail to ensure we hit server1 twice via round-robin
      const client = axios.create({
        adapter: createMockAdapter(
          new Map([
            ['server1', { status: 500, error: true }],
            ['server2', { status: 500, error: true }],
          ])
        ) as any,
      });

      const handle = attachLoadBalancer(client, {
        targets: ['http://server1.example.com', 'http://server2.example.com'],
        health: { failureThreshold: 2 },
      });

      // First failure (server1 via round-robin)
      try {
        await client.get('/api/test');
      } catch {
        // Expected
      }

      let targets = handle.getTargets();
      const server1 = targets.find((t) => t.url.includes('server1'));
      expect(server1!.failures).toBe(1);
      expect(server1!.healthy).toBe(true);

      // Second request goes to server2 (round-robin)
      try {
        await client.get('/api/test');
      } catch {
        // Expected
      }

      // Third request goes back to server1 (round-robin cycle)
      try {
        await client.get('/api/test');
      } catch {
        // Expected
      }

      targets = handle.getTargets();
      const server1After = targets.find((t) => t.url.includes('server1'));
      expect(server1After!.failures).toBe(2);
      expect(server1After!.healthy).toBe(false);

      handle.detach();
    });

    it('should reset health state', async () => {
      const client = axios.create({
        adapter: createMockAdapter(
          new Map([['server1', { status: 500, error: true }]])
        ) as any,
      });

      const handle = attachLoadBalancer(client, {
        targets: ['http://server1.example.com', 'http://server2.example.com'],
        health: { failureThreshold: 2 },
      });

      // Trigger failures
      try {
        await client.get('/api/test');
      } catch {
        // Expected
      }
      try {
        await client.get('/api/test');
      } catch {
        // Expected
      }

      // Reset
      handle.resetHealth();

      const targets = handle.getTargets();
      expect(targets.every((t) => t.healthy)).toBe(true);
      expect(targets.every((t) => t.failures === 0)).toBe(true);

      handle.detach();
    });
  });

  describe('configuration validation', () => {
    it('should throw error for empty targets', () => {
      const client = axios.create();
      expect(() =>
        attachLoadBalancer(client, { targets: [] })
      ).toThrow('At least one target is required');
    });

    it('should throw error for invalid URL', () => {
      const client = axios.create();
      expect(() =>
        attachLoadBalancer(client, { targets: ['not-a-url'] })
      ).toThrow('Invalid URL');
    });
  });
});
