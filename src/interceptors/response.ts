import type { AxiosResponse, AxiosError, AxiosInstance } from 'axios';
import type { ResolvedConfig, BalancedRequestConfig, LoggerFn } from '../types';
import { BALANCER_STATE_KEY } from '../types';
import type { HealthTracker } from '../health';

/**
 * Error classification for retry decisions.
 */
type ErrorType = 'network' | 'timeout' | '5xx' | 'other';

/**
 * Creates the response success interceptor.
 */
export function createResponseInterceptor(
  _config: ResolvedConfig,
  health: HealthTracker,
  log: LoggerFn
): (response: AxiosResponse) => AxiosResponse {
  return (response: AxiosResponse): AxiosResponse => {
    const config = response.config as BalancedRequestConfig;
    const state = config[BALANCER_STATE_KEY];

    if (state) {
      const latencyMs = Date.now() - state.startTime;

      // Decrement in-flight counter
      health.decrementInFlight(state.target.id);

      // Record success with latency
      health.recordSuccess(state.target.id, latencyMs);

      log(`Request succeeded: ${state.target.id} latency=${latencyMs}ms`);
    }

    return response;
  };
}

/**
 * Creates the response error interceptor.
 */
export function createErrorInterceptor(
  config: ResolvedConfig,
  health: HealthTracker,
  axios: AxiosInstance,
  log: LoggerFn
): (error: AxiosError) => Promise<AxiosResponse> {
  return async (error: AxiosError): Promise<AxiosResponse> => {
    const requestConfig = error.config as BalancedRequestConfig | undefined;
    const state = requestConfig?.[BALANCER_STATE_KEY];

    if (state) {
      // Decrement in-flight counter
      health.decrementInFlight(state.target.id);

      // Classify error
      const errorType = classifyError(error);
      log(`Request failed: ${state.target.id} error=${errorType}`);

      // Record failure with health tracker
      health.recordFailure(state.target.id);

      // Check if retry is eligible
      if (shouldRetry(config, state.attempt, errorType, error)) {
        log(`Retrying request (attempt ${state.attempt + 1}/${config.retry.maxRetries + 1})`);

        // Wait for backoff
        if (config.retry.backoffMs > 0) {
          await sleep(config.retry.backoffMs);
        }

        // Check if request was cancelled during backoff
        if (error.config?.signal?.aborted) {
          log('Request cancelled during retry backoff');
          throw error;
        }

        // Retry with the same config (interceptor will select new target)
        // Clear the current state so interceptor knows this is a retry
        if (requestConfig) {
          // Keep the state so interceptor knows the attempt number and previous target
          return axios.request(requestConfig);
        }
      }
    }

    // Rethrow original error (never wrap)
    throw error;
  };
}

/**
 * Classifies an Axios error for retry decisions.
 */
function classifyError(error: AxiosError): ErrorType {
  // Network error (no response)
  if (!error.response) {
    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      return 'timeout';
    }
    return 'network';
  }

  // HTTP status-based classification
  const status = error.response.status;
  if (status >= 500 && status < 600) {
    return '5xx';
  }

  return 'other';
}

/**
 * Determines if a request should be retried.
 */
function shouldRetry(
  config: ResolvedConfig,
  currentAttempt: number,
  errorType: ErrorType,
  error: AxiosError
): boolean {
  // Retries must be enabled
  if (!config.retry.enabled) {
    return false;
  }

  // Must not exceed max retries (attempt 1 = original, so retry after maxRetries + 1)
  if (currentAttempt > config.retry.maxRetries) {
    return false;
  }

  // Error type must be in retryOn list
  if (!config.retry.retryOn.includes(errorType as 'network' | 'timeout' | '5xx')) {
    return false;
  }

  // Request must not be cancelled
  if (error.config?.signal?.aborted) {
    return false;
  }

  return true;
}

/**
 * Sleep for a given number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
