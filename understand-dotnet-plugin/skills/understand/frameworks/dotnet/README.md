# .NET Framework Detection — Decision Tree

This file orchestrates detection across all .NET framework types. Each individual framework README covers its own detection signals. This file tells agents which framework README to load based on scan-manifest signals.

---

## Load order note for agents

Agents always load `skills/understand/languages/csharp.md` (generic C# reference — LINQ, async/await, records, DI, pattern matching) for general C# semantics. When `framework` metadata resolves to a .NET project, additionally load `frameworks/dotnet/languages/csharp.md` (or `csharp-legacy-patterns.md`) for legacy/Web-Forms-era C# idioms that the generic file doesn't cover: `HttpContext.Current`, code-behind partial classes, `DataSet`/`DataTable`, APM async, etc.

---

## Detection decision tree

Apply these checks in order. The first match determines the framework classification.

```
1. Is there a .csproj or .vbproj file with <Project Sdk="...">?
   Yes → parse SDK identifier and TargetFramework

2. What is the SDK or project type?
   ├── "Microsoft.NET.Sdk"          → check TargetFramework + next-level signals
   │   ├── net48, net472, etc.      → legacy framework candidate
   │   ├── net6.0, net8.0, net9.0   → modern .NET candidate
   │   └── no TargetFramework        → library (default)
   ├── "Microsoft.NET.Sdk.Web"      → web project candidate
   ├── "Microsoft.NET.Sdk.Razor"    → Blazor candidate
   ├── "Microsoft.NET.Sdk.WindowsDesktop" or "Microsoft.NET.Sdk.Desktop" → WinForms/WPF candidate
   └── legacy (no SDK attribute, ToolsVersion present) → .NET Framework candidate

3. Refine framework classification from file presence (run in parallel):
   ├── .aspx/.ascx/.master/.ashx files present?
   │   AND System.Web reference in .csproj?
   │   → webforms
   ├── .razor files present?
   │   → blazor
   ├── Controllers/ folder with classes ending in Controller
   │   AND [Route]/[Http*] attributes detected
   │   AND TargetFramework is net4x?
   │   → mvc (ASP.NET MVC 5 on .NET Framework)
   │   AND TargetFramework is net6.0+?
   │   → mvc (ASP.NET Core MVC)
   ├── Controllers/ folder with ApiController base class
   │   OR classes ending in Controller with [ApiController] attribute
   │   → webapi
   ├── Form*.Designer.cs files present
   │   AND Application.Run() call in Program.cs/Main?
   │   → winforms
   ├── IHostedService or BackgroundService base class usage detected?
   │   → worker
   ├── MapGet/MapPost/MapGroup calls in Program.cs
   │   AND no Controller classes?
   │   → minimal-api (tagged under webapi or generic web)
   └── None of the above?
       → library
```

Once the framework is classified, load the corresponding framework README:

| Framework | README to load |
|---|---|
| `webforms` | `frameworks/dotnet/webforms/README.md` |
| `mvc` | `frameworks/dotnet/mvc/README.md` |
| `webapi` | `frameworks/dotnet/webapi/README.md` |
| `blazor` | `frameworks/dotnet/blazor/README.md` |
| `winforms` | `frameworks/dotnet/winforms/README.md` |
| `worker` | `frameworks/dotnet/worker/README.md` |
| `library` | No additional README — library analysis uses generic C# reference |

---

## Edge cases

- **Mixed-framework solutions:** A solution can contain both Web Forms and MVC projects. Classify per-project, not per-solution. The `framework` field on each `module` node is per-project.
- **Partially migrated repos:** A single project may reference `System.Web` AND `Microsoft.NET.Sdk.Web`. Classify by dominant pattern — if `.aspx` files exist, it's Web Forms. If only Controllers exist, it's MVC.
- **Class library referenced by a web project:** The class library has `framework: "library"`. The web project has `framework: "webforms"`. The `REFERENCES_PROJECT` edge between them carries no framework tag — framework is per-node.
- **Blazor with prerendering:** A Blazor Server project renders on the server. Classify as `blazor`, not `mvc`, even if it has some Razor Pages. The presence of `.razor` files with `@page` directives is definitive.
