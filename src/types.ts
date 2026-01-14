import type { AxiosInstance, InternalAxiosRequestConfig } from 'axios';

/**
 * Target can be a simple URL string or a detailed configuration object.
 */
export type Target = string | TargetConfig;

/**
 * Detailed target configuration.
 */
export interface TargetConfig {
  /** Unique identifier for the target. Auto-generated from URL if not provided. */
  id?: string;
  /** Base URL for this target. */
  url: string;
  /** Weight for weighted-random strategy. Defaults to 1. */
  weight?: number;
  /** Opaque metadata, never interpreted by the library. */
  metadata?: Record<string, unknown>;
}

/**
 * Internal resolved target with all fields normalized.
 */
export interface ResolvedTarget {
  id: string;
  url: string;
  weight: number;
  metadata: Record<string, unknown>;
}

/**
 * Available load-balancing strategies.
 */
export type BalancingStrategy =
  | 'round-robin'
  | 'random'
  | 'weighted-random'
  | 'least-requests'
  | 'ewma-latency';

/**
 * Health tracking configuration.
 */
export interface HealthConfig {
  /** Enable health tracking. Defaults to true. */
  enabled?: boolean;
  /** Number of consecutive failures before marking unhealthy. Defaults to 3. */
  failureThreshold?: number;
  /** Number of consecutive successes to recover from cooling. Defaults to 2. */
  successThreshold?: number;
  /** Time in ms to wait before probing unhealthy target. Defaults to 30000. */
  coolDownMs?: number;
  /** Request timeout for health consideration. Defaults to 5000. */
  timeoutMs?: number;
  /** Decay factor for EWMA latency calculation (0-1). Defaults to 0.2. */
  ewmaDecay?: number;
  /** Interval in ms between probe attempts for cooling targets. Defaults to 10000. */
  probeIntervalMs?: number;
}

/**
 * Retry configuration.
 */
export interface RetryConfig {
  /** Enable retries. Defaults to false. */
  enabled?: boolean;
  /** Maximum number of retry attempts. Defaults to 2. */
  maxRetries?: number;
  /** Error types that trigger retries. Defaults to ['network', 'timeout', '5xx']. */
  retryOn?: ('network' | 'timeout' | '5xx')[];
  /** Fixed delay in ms between retries. Defaults to 1000. */
  backoffMs?: number;
}

/**
 * Logger function signature.
 */
export type LoggerFn = (message: string, ...args: unknown[]) => void;

/**
 * Main load balancer configuration.
 */
export interface LoadBalancerConfig {
  /** List of target URLs or configurations. At least one required. */
  targets: Target[];
  /** Load-balancing strategy. Defaults to 'round-robin'. */
  strategy?: BalancingStrategy;
  /** Health tracking configuration. */
  health?: HealthConfig;
  /** Retry configuration. */
  retry?: RetryConfig;
  /** How to rewrite URLs. 'baseURL' modifies baseURL, 'absolute' modifies url directly. Defaults to 'baseURL'. */
  urlMode?: 'baseURL' | 'absolute';
  /** Key to inject metadata into request config. Optional. */
  metadataKey?: string;
  /** Enable debug logging. Defaults to false. */
  debug?: boolean;
  /** Custom logger function. Defaults to console.debug. */
  logger?: LoggerFn;
}

/**
 * Resolved configuration with all defaults applied.
 */
export interface ResolvedConfig {
  targets: ResolvedTarget[];
  strategy: BalancingStrategy;
  health: Required<HealthConfig>;
  retry: Required<RetryConfig>;
  urlMode: 'baseURL' | 'absolute';
  metadataKey?: string;
  debug: boolean;
  logger: LoggerFn;
}

/**
 * Handle returned by attachLoadBalancer for introspection and lifecycle control.
 */
export interface LoadBalancerHandle {
  /** Get status of all targets. */
  getTargets(): TargetStatus[];
  /** Get the current balancing strategy. */
  getStrategy(): BalancingStrategy;
  /** Reset health state for a specific target or all targets. */
  resetHealth(targetId?: string): void;
  /** Remove interceptors and cleanup resources. Idempotent. */
  detach(): void;
}

/**
 * Target status for observability.
 */
export interface TargetStatus {
  id: string;
  url: string;
  healthy: boolean;
  inFlight: number;
  latencyEWMA?: number;
  failures: number;
  successes: number;
}

/**
 * Metadata injected into request config when metadataKey is set.
 */
export interface RequestMetadata {
  targetId: string;
  targetUrl: string;
  attempt: number;
  strategy: BalancingStrategy;
}

/**
 * Symbol key for storing internal balancer state on request config.
 */
export const BALANCER_STATE_KEY = Symbol('axios-load-balancer-state');

/**
 * Internal state attached to each request config.
 */
export interface BalancerRequestState {
  target: ResolvedTarget;
  startTime: number;
  attempt: number;
}

/**
 * Extended request config with balancer state.
 */
export interface BalancedRequestConfig extends InternalAxiosRequestConfig {
  [BALANCER_STATE_KEY]?: BalancerRequestState;
}

/**
 * Function signature for attachLoadBalancer.
 */
export type AttachLoadBalancer = (
  axiosInstance: AxiosInstance,
  config: LoadBalancerConfig
) => LoadBalancerHandle;
