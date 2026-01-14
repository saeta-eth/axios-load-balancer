import type {
  LoadBalancerConfig,
  ResolvedConfig,
  Target,
  ResolvedTarget,
  HealthConfig,
  RetryConfig,
} from './types';
import { generateTargetId, defaultLogger } from './utils';

/**
 * Default values for health configuration.
 */
const DEFAULT_HEALTH: Required<HealthConfig> = {
  enabled: true,
  failureThreshold: 3,
  successThreshold: 2,
  coolDownMs: 30_000,
  timeoutMs: 5_000,
  ewmaDecay: 0.2,
  probeIntervalMs: 10_000,
};

/**
 * Default values for retry configuration.
 */
const DEFAULT_RETRY: Required<RetryConfig> = {
  enabled: false,
  maxRetries: 2,
  retryOn: ['network', 'timeout', '5xx'],
  backoffMs: 1000,
};

/**
 * Resolves and validates the load balancer configuration.
 * Throws on validation errors.
 */
export function resolveConfig(config: LoadBalancerConfig): ResolvedConfig {
  // Validate targets
  if (!config.targets || config.targets.length === 0) {
    throw new Error('axios-load-balancer: At least one target is required');
  }

  // Resolve targets
  const resolvedTargets = config.targets.map(resolveTarget);

  // Check for duplicate IDs and URLs in a single pass
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  for (const target of resolvedTargets) {
    if (seenIds.has(target.id)) {
      throw new Error(`axios-load-balancer: Duplicate target ID: ${target.id}`);
    }
    if (seenUrls.has(target.url)) {
      throw new Error(`axios-load-balancer: Duplicate target URL: ${target.url}`);
    }
    seenIds.add(target.id);
    seenUrls.add(target.url);
  }

  // Validate strategy
  const strategy = config.strategy ?? 'round-robin';
  const validStrategies = ['round-robin', 'random', 'weighted-random', 'least-requests', 'ewma-latency'];
  if (!validStrategies.includes(strategy)) {
    throw new Error(`axios-load-balancer: Invalid strategy: ${strategy}`);
  }

  // Resolve health config
  const health: Required<HealthConfig> = {
    ...DEFAULT_HEALTH,
    ...config.health,
  };

  // Validate health config values
  if (health.failureThreshold < 1) {
    throw new Error('axios-load-balancer: failureThreshold must be at least 1');
  }
  if (health.successThreshold < 1) {
    throw new Error('axios-load-balancer: successThreshold must be at least 1');
  }
  if (health.coolDownMs < 0) {
    throw new Error('axios-load-balancer: coolDownMs must be non-negative');
  }
  if (health.ewmaDecay <= 0 || health.ewmaDecay > 1) {
    throw new Error('axios-load-balancer: ewmaDecay must be between 0 (exclusive) and 1 (inclusive)');
  }

  // Resolve retry config
  const retry: Required<RetryConfig> = {
    ...DEFAULT_RETRY,
    ...config.retry,
  };

  // Validate retry config values
  if (retry.maxRetries < 0) {
    throw new Error('axios-load-balancer: maxRetries must be non-negative');
  }
  if (retry.backoffMs < 0) {
    throw new Error('axios-load-balancer: backoffMs must be non-negative');
  }

  return {
    targets: resolvedTargets,
    strategy,
    health,
    retry,
    urlMode: config.urlMode ?? 'baseURL',
    metadataKey: config.metadataKey,
    debug: config.debug ?? false,
    logger: config.logger ?? defaultLogger,
  };
}

/**
 * Resolves a single target to its normalized form.
 */
function resolveTarget(target: Target): ResolvedTarget {
  if (typeof target === 'string') {
    return {
      id: generateTargetId(target),
      url: normalizeUrl(target),
      weight: 1,
      metadata: {},
    };
  }

  // Validate URL
  if (!target.url) {
    throw new Error('axios-load-balancer: Target must have a URL');
  }

  const url = normalizeUrl(target.url);
  const id = target.id ?? generateTargetId(url);

  // Validate weight
  const weight = target.weight ?? 1;
  if (weight <= 0) {
    throw new Error(`axios-load-balancer: Target weight must be positive, got ${weight} for ${id}`);
  }

  return {
    id,
    url,
    weight,
    metadata: target.metadata ?? {},
  };
}

/**
 * Normalizes a URL by ensuring it has a protocol and removing trailing slashes.
 */
function normalizeUrl(url: string): string {
  let normalized = url.trim();

  // Remove trailing slashes
  normalized = normalized.replace(/\/+$/, '');

  // Validate URL format
  try {
    new URL(normalized);
  } catch {
    throw new Error(`axios-load-balancer: Invalid URL: ${url}`);
  }

  return normalized;
}

/**
 * Checks if the configuration has only a single target.
 * Used to skip balancing logic for optimization.
 */
export function isSingleTarget(config: ResolvedConfig): boolean {
  return config.targets.length === 1;
}
