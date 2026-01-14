/**
 * axios-load-balancer
 *
 * A lightweight, interceptor-based load-balancing plugin for Axios that
 * distributes requests across multiple upstreams using configurable strategies,
 * health tracking, and failure handling.
 */

export { attachLoadBalancer } from './attach';

export type {
  // Main config types
  LoadBalancerConfig,
  LoadBalancerHandle,

  // Target types
  Target,
  TargetConfig,
  TargetStatus,

  // Strategy
  BalancingStrategy,

  // Sub-configs
  HealthConfig,
  RetryConfig,

  // Metadata
  RequestMetadata,

  // Logger
  LoggerFn,
} from './types';
