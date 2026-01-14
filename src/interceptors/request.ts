import type { InternalAxiosRequestConfig } from 'axios';
import type {
  ResolvedConfig,
  ResolvedTarget,
  BalancedRequestConfig,
  LoggerFn,
  RequestMetadata,
} from '../types';
import { BALANCER_STATE_KEY } from '../types';
import { rewriteBaseURL, rewriteAbsoluteURL } from '../utils';
import type { HealthTracker } from '../health';
import type { Strategy } from '../strategies';

/**
 * Creates the request interceptor function.
 */
export function createRequestInterceptor(
  config: ResolvedConfig,
  health: HealthTracker,
  strategy: Strategy,
  log: LoggerFn
): (requestConfig: InternalAxiosRequestConfig) => InternalAxiosRequestConfig {
  return (requestConfig: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
    const balancedConfig = requestConfig as BalancedRequestConfig;

    // Check if this is a retry (already has balancer state)
    const existingState = balancedConfig[BALANCER_STATE_KEY];
    const attempt = existingState ? existingState.attempt + 1 : 1;

    // Select target
    let target: ResolvedTarget;
    let failOpen = false;

    // Get selectable targets (healthy + probing)
    let selectableTargets = health.getSelectableTargets();

    // If no selectable targets, fail-open: use all targets
    if (selectableTargets.length === 0) {
      log('No healthy targets available, entering fail-open mode');
      failOpen = true;
      selectableTargets = health.getAllTargets();
    }

    // For retries, try to exclude the previous target
    if (existingState && selectableTargets.length > 1) {
      const previousTargetId = existingState.target.id;
      const filteredTargets = selectableTargets.filter(t => t.id !== previousTargetId);
      if (filteredTargets.length > 0) {
        selectableTargets = filteredTargets;
      }
    }

    // Select using strategy
    target = strategy.select(selectableTargets, health);

    log(
      `Selected target: ${target.id} (${target.url})` +
      (failOpen ? ' [fail-open]' : '') +
      ` attempt=${attempt}`
    );

    // Increment in-flight counter
    health.incrementInFlight(target.id);

    // Rewrite URL
    if (config.urlMode === 'absolute') {
      rewriteAbsoluteURL(balancedConfig, target.url);
    } else {
      rewriteBaseURL(balancedConfig, target.url);
    }

    // Store balancer state
    balancedConfig[BALANCER_STATE_KEY] = {
      target,
      startTime: Date.now(),
      attempt,
    };

    // Inject metadata if configured
    if (config.metadataKey) {
      const metadata: RequestMetadata = {
        targetId: target.id,
        targetUrl: target.url,
        attempt,
        strategy: config.strategy,
      };
      (balancedConfig as unknown as Record<string, unknown>)[config.metadataKey] = metadata;
    }

    return balancedConfig;
  };
}
