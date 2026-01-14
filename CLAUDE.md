# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
bun test                    # Run all tests
bun test tests/unit         # Run unit tests only
bun test --watch            # Watch mode
bun run build               # Build ESM, CJS, and type definitions
bun run typecheck           # Type check without emitting
```

## Architecture

This is an interceptor-based load balancer for Axios. It attaches request/response interceptors to distribute requests across multiple targets.

### Core Flow

```
attachLoadBalancer(axios, config)
    ↓
Request Interceptor (src/interceptors/request.ts)
    → Select target via Strategy
    → Increment in-flight counter
    → Rewrite URL (baseURL or absolute mode)
    → Store state on request config
    ↓
Response Interceptor (src/interceptors/response.ts)
    → Record latency, update EWMA
    → Report success/failure to HealthTracker
    → Handle retries if configured
```

### Key Components

- **HealthTracker** (`src/health/index.ts`): Manages target health states (healthy → unhealthy → cooling → healthy). Uses timer-based probes for recovery.
- **Strategies** (`src/strategies/`): Stateless selectors. Round-robin maintains index; EWMA/least-requests query HealthTracker for metrics.
- **ProbeScheduler** (`src/health/prober.ts`): Schedules periodic probes for cooling targets. Targets in cooling state receive traffic only when probe-eligible.

### Health State Machine

```
healthy ──[failures ≥ threshold]──→ unhealthy
                                        │
                                   [coolDownMs]
                                        ↓
healthy ←──[successes ≥ threshold]── cooling
```

### Fail-Open Behavior

When all targets are unhealthy, the balancer selects from ALL targets (fail-open) rather than blocking requests.

### Single-Target Optimization

When only one target is configured, balancing logic is skipped entirely—just URL rewriting.

## Design Constraints

- Zero runtime dependencies (axios is peer dependency)
- Never wrap or mutate Axios errors
- Never block requests due to balancer state
- Respect AbortSignal/cancellation tokens
- O(1) target selection
