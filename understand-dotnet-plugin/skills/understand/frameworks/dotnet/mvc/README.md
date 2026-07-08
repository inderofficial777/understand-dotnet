# ASP.NET MVC — Detection-Only Stub

**Full content deferred.** MVC analysis is not yet an active priority (Web Forms is). This stub exists to prevent misclassification — an MVC project should not be analyzed as Web Forms.

## Detection signals

- Classes ending in `Controller` that inherit from `System.Web.Mvc.Controller` (ASP.NET MVC 5 on .NET Framework) or `Microsoft.AspNetCore.Mvc.Controller` (ASP.NET Core MVC)
- `[Route]`, `[HttpGet]`, `[HttpPost]`, `[HttpPut]`, `[HttpDelete]` attributes on controller actions
- `Views/` folder with `.cshtml` (Razor) files
- `AreaRegistration` classes for area-based routing
- `RouteConfig.RegisterRoutes(RouteTable.Routes)` — ASP.NET MVC 5
- `app.MapControllerRoute(...)` in `Program.cs` — ASP.NET Core MVC
- `_ViewStart.cshtml`, `_Layout.cshtml` in `Views/Shared/`

When MVC is detected, set `framework: "mvc"` on the project node. Do NOT load `frameworks/dotnet/webforms/` files for this project.
