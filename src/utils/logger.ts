import type { LoggerFn, ResolvedConfig } from '../types';

/** No-op logger for when debug is disabled. */
const noop: LoggerFn = () => {};

/**
 * Creates a logger that respects the debug flag.
 * Only logs when debug is enabled.
 */
export function createLogger(config: ResolvedConfig): LoggerFn {
  if (!config.debug) {
    return noop;
  }

  return (message: string, ...args: unknown[]) => {
    config.logger(`[axios-load-balancer] ${message}`, ...args);
  };
}

/**
 * Default logger using console.debug.
 */
export const defaultLogger: LoggerFn = (message: string, ...args: unknown[]) => {
  console.debug(message, ...args);
};
