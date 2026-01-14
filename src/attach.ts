import type { AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import type { LoadBalancerConfig, LoadBalancerHandle, ResolvedConfig } from './types';
import { resolveConfig, isSingleTarget } from './config';
import { createLogger, rewriteAbsoluteURL } from './utils';
import { HealthTracker } from './health';
import { createStrategy } from './strategies';
import {
  createRequestInterceptor,
  createResponseInterceptor,
  createErrorInterceptor,
} from './interceptors';

/**
 * Attaches a load balancer to an Axios instance.
 *
 * Registers request and response interceptors that distribute requests
 * across multiple targets using the configured strategy.
 *
 * @param axiosInstance - The Axios instance to attach to
 * @param config - Load balancer configuration
 * @returns A handle for introspection and lifecycle control
 */
export function attachLoadBalancer(
  axiosInstance: AxiosInstance,
  config: LoadBalancerConfig
): LoadBalancerHandle {
  // Resolve and validate configuration
  const resolvedConfig = resolveConfig(config);
  const log = createLogger(resolvedConfig);

  log('Initializing load balancer', {
    targets: resolvedConfig.targets.length,
    strategy: resolvedConfig.strategy,
  });

  // Single target optimization
  if (isSingleTarget(resolvedConfig)) {
    log('Single target detected, using passthrough mode');
    return createSingleTargetHandle(axiosInstance, resolvedConfig);
  }

  // Create health tracker
  const health = new HealthTracker(resolvedConfig.targets, resolvedConfig, log);

  // Create strategy
  const strategy = createStrategy(resolvedConfig.strategy);

  // Create interceptors
  const requestInterceptor = createRequestInterceptor(resolvedConfig, health, strategy, log);
  const responseInterceptor = createResponseInterceptor(resolvedConfig, health, log);
  const errorInterceptor = createErrorInterceptor(resolvedConfig, health, axiosInstance, log);

  // Register interceptors
  const requestInterceptorId = axiosInstance.interceptors.request.use(requestInterceptor);
  const responseInterceptorId = axiosInstance.interceptors.response.use(
    responseInterceptor,
    errorInterceptor
  );

  let detached = false;

  // Return handle
  return {
    getTargets() {
      return health.getAllStatuses();
    },

    getStrategy() {
      return resolvedConfig.strategy;
    },

    resetHealth(targetId?: string) {
      health.reset(targetId);
      log(`Health reset${targetId ? ` for target: ${targetId}` : ' for all targets'}`);
    },

    detach() {
      if (detached) {
        return;
      }
      detached = true;

      // Remove interceptors
      axiosInstance.interceptors.request.eject(requestInterceptorId);
      axiosInstance.interceptors.response.eject(responseInterceptorId);

      // Cleanup health tracker resources
      health.destroy();

      log('Load balancer detached');
    },
  };
}

/**
 * Creates a handle for single-target mode.
 * Simply rewrites the URL without strategy selection or health tracking.
 */
function createSingleTargetHandle(
  axiosInstance: AxiosInstance,
  config: ResolvedConfig
): LoadBalancerHandle {
  const target = config.targets[0]!;
  const log = createLogger(config);

  // Simple request interceptor that just rewrites the URL
  const requestInterceptor = (requestConfig: InternalAxiosRequestConfig) => {
    if (config.urlMode === 'absolute') {
      rewriteAbsoluteURL(requestConfig, target.url);
    } else {
      requestConfig.baseURL = target.url;
    }

    // Inject metadata if configured
    if (config.metadataKey) {
      (requestConfig as unknown as Record<string, unknown>)[config.metadataKey] = {
        targetId: target.id,
        targetUrl: target.url,
        attempt: 1,
        strategy: config.strategy,
      };
    }

    return requestConfig;
  };

  const requestInterceptorId = axiosInstance.interceptors.request.use(requestInterceptor);

  let detached = false;

  return {
    getTargets() {
      return [
        {
          id: target.id,
          url: target.url,
          healthy: true,
          inFlight: 0,
          failures: 0,
          successes: 0,
        },
      ];
    },

    getStrategy() {
      return config.strategy;
    },

    resetHealth() {
      // No-op for single target
    },

    detach() {
      if (detached) {
        return;
      }
      detached = true;

      axiosInstance.interceptors.request.eject(requestInterceptorId);
      log('Load balancer detached (single target mode)');
    },
  };
}
