# Worker Services — Detection-Only Stub

**Full content deferred.** Worker service analysis is not yet an active priority (Web Forms is). This stub exists to prevent misclassification.

## Detection signals

- Class implementing `IHostedService` or inheriting from `BackgroundService`
- `Microsoft.Extensions.Hosting` namespace usage (modern) or direct `Thread`/`Timer` usage in a service role
- `ExecuteAsync(CancellationToken)` override in `BackgroundService` subclass
- `builder.Services.AddHostedService<T>()` in `Program.cs`
- `IHostedService` registration via `services.AddSingleton<IHostedService, T>()`
- `System.Threading.Timer` or `System.Timers.Timer` with long-running callback in a service class
- Cron expression or configurable interval in a hosted service constructor

When a Worker service is detected, set `framework: "worker"` on the project node. Populate `hostedServiceType` (`background` for `BackgroundService`, `scoped`/`singleton` based on DI registration) and `scheduleExpression` if a cron/timer interval is detectable.
