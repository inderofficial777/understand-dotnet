# ASP.NET Web API — Detection-Only Stub

**Full content deferred.** Web API analysis is not yet an active priority (Web Forms is). This stub exists to prevent misclassification.

## Detection signals

- Classes ending in `Controller` that inherit from `System.Web.Http.ApiController` (ASP.NET Web API 2 on .NET Framework) or `Microsoft.AspNetCore.Mvc.ControllerBase` with `[ApiController]` attribute (ASP.NET Core Web API)
- `[ApiController]` attribute on controller classes
- `[Route("api/...")]` attribute on controller or action level
- `[HttpGet]`, `[HttpPost]`, `[HttpPut]`, `[HttpDelete]` returning `IActionResult` or `HttpResponseMessage`
- `HttpConfiguration` and `WebApiConfig.Register` — Web API 2 (.NET Framework)
- `builder.Services.AddControllers()` in `Program.cs` — ASP.NET Core

When Web API is detected, set `framework: "webapi"` on the project node. Do NOT load `frameworks/dotnet/webforms/` or `frameworks/dotnet/mvc/` files for this project.
