# Blazor — Detection-Only Stub

**Full content deferred.** Blazor analysis is not yet an active priority (Web Forms is). This stub exists to prevent misclassification.

## Detection signals

- `.razor` files with `@page` directive at the top
- `Microsoft.AspNetCore.Components` namespace usage
- `ComponentBase` base class inheritance
- `@code {}` blocks in `.razor` files
- `builder.Services.AddRazorComponents()` or `builder.Services.AddServerSideBlazor()` in `Program.cs`
- Blazor Server: `app.MapBlazorHub()`, `HubConnection` usage
- Blazor WASM: `builder.Services.AddHttpClient()`, WASM runtime references in `.csproj`
- `<Router>` and `<Found>` components in `App.razor`
- Component parameters with `[Parameter]` attribute
- Cascading parameters with `[CascadingParameter]` attribute

When Blazor is detected, set `framework: "blazor"` and populate `componentType`, `renderMode`, `routeAttribute`, and `cascadingParams` where detectable on `component` nodes. Do NOT load `frameworks/dotnet/webforms/` or `frameworks/dotnet/mvc/` files for this project.
