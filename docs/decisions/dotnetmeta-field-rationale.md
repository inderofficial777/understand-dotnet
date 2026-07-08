# DotNetMeta Field Rationale

> Why each field exists or was cut. Governs the `DotNetMeta` interface in
> `packages/core/src/types.ts`. Revisit only when adding a new .NET framework.

---

## Guiding principle

This tool is a **codebase understanding engine** (AGENTS.md). The graph it produces
is consumed by documentation generation, architecture analysis, business capability
extraction, and — separately — by upgrade-assistant for migration planning.

Every `dotNetMeta` field must serve one of:

1. **Identity** — what is this thing? (file paths, names)
2. **Relationship** — what is it connected to? (master page, code-behind)
3. **Signal** — what's the migration impact? (ViewState, deprecated packages, inline SQL)

Fields that are derivable, redundant with the graph structure, or only relevant
at upgrade-assistant time do not belong here.

---

## Fields that survived

| Field | Concept | Purpose |
|---|---|---|
| `namespace` | CodeBehindClass | Identity — the CLR namespace of a code-behind class. Not derivable from file path (namespaces can diverge). |
| `markupFile` | WebFormsPage, WebFormsUserControl, MasterPage | Identity — the .aspx/.ascx/.master path. Required for partial class resolution. |
| `codeBehindFile` | WebFormsPage, WebFormsUserControl, MasterPage | Identity — the .aspx.cs/.ascx.cs/.master.cs path. Required for partial class resolution. |
| `designerFile` | WebFormsPage, WebFormsUserControl | Identity — the .designer.cs path. AGENTS.md gotcha: "You need both to resolve event handler bindings." |
| `masterPage` | WebFormsPage | Relationship — which master layout a page uses. Critical for master chain resolution. |
| `viewStateEnabled` | WebFormsPage | Signal — ViewState doesn't exist in Blazor/Razor Pages. The absence of `EnableViewState="false"` means it's on (AGENTS.md gotcha). |
| `sdkStyle` | MsBuildProject | Signal — SDK-style vs legacy determines whether the project opens in modern tooling. |
| `targetFramework` | MsBuildProject | Identity + Signal — net48 vs net8.0. The primary migration axis. |
| `outputType` | MsBuildProject | Identity — exe, library, winexe, etc. |
| `packageId` | NuGetPackage | Identity — the NuGet package ID. |
| `packageVersion` | NuGetPackage | Identity — the resolved version. |
| `isDeprecated` | NuGetPackage | Signal — marks packages that need replacement. Graph quality check #5. |
| `latestStableVersion` | NuGetPackage | Signal — tells upgrade-assistant what to upgrade to. Graph quality check #5. |
| `targetFrameworkCompatibility` | NuGetPackage | Signal — whether the package version supports the project's target framework. Graph quality check #5. |
| `configEnvironment` | WebConfig | Identity — which environment this merged config represents (Debug, Release, Production). |
| `authMode` | WebConfig | Signal + Security — Windows, Forms, None. |
| `customErrorsMode` | WebConfig | Signal + Security — `Off` is a security misconfiguration per AGENTS.md. |
| `viewStateKey` | ViewStateBinding | Identity — the specific ViewState key being accessed. Graph quality check #4. |
| `viewStateAccessType` | ViewStateBinding | Signal — read vs write. Determines impact of ViewState removal. |
| `enclosingMethod` | ViewStateBinding | Identity — which method contains the access. Enables drill-down without a graph traversal. |
| `controlId` | PostbackEventHandler | Identity — which server control triggers the event. Graph quality check #1. |
| `eventName` | PostbackEventHandler | Identity — Click, RowCommand, etc. |
| `handlerName` | PostbackEventHandler | Identity — the method name. Distinguishes `btnSave_Click` from `btnCancel_Click`. |
| `sqlText` | AdoNetQuery, StoredProcRef | Signal — raw SQL in C# is a hard migration blocker. Every call site must be surfaced for upgrade-assistant. |

### `framework` (new — Framework identity)

**Added in Phase 2.** Root-level classification that determines which framework-specific guidance downstream agents load. Populated by `framework-detector.ts` from `.csproj` SDK type, TargetFramework, file presence heuristics. Every project node carries this if classifiable. Without it, an agent can't distinguish a Web Forms page from a Blazor component or WinForms form at the graph level.

### `frameworkVersion` (new — Framework identity)

**Added in Phase 2.** The specific .NET runtime version: "4.8", "core-6", "core-8", "core-9". Populated from `TargetFramework` in `.csproj`. Primary migration axis — net48 vs net8.0 determines rewrite scope.

### `routeTemplate`, `httpMethod`, `actionName`, `controllerName`, `filterAttributes`, `returnsType` (new — MVC / Web API)

**Added in Phase 2.** Together identify a controller action as a routable endpoint. `routeTemplate` is the `[Route("...")]` value; `httpMethod` comes from `[HttpGet]`/`[HttpPost]` etc.; `controllerName`/`actionName` identify the handler; `filterAttributes` capture applied filters for migration assessment; `returnsType` distinguishes `IActionResult` from `JsonResult`/`ViewResult` etc. Populated by `signal-tagger.ts` from attribute scanning on classes ending in `Controller`.

### `componentType`, `renderMode`, `routeAttribute`, `cascadingParams` (new — Blazor)

**Added in Phase 2.** `componentType` distinguishes page, layout, or shared component — determines how the component is routed and rendered. `renderMode` (server/wasm/auto/static) is the primary migration axis for Blazor Server → WASM moves. `routeAttribute` captures the `@page` directive for page components. `cascadingParams` track parent→child parameter flow. Populated by `signal-tagger.ts` from `.razor` file scanning.

### `formTitle`, `isMainForm` (new — WinForms)

**Added in Phase 2.** `formTitle` is the window title from the designer file. `isMainForm` identifies the form passed to `Application.Run()` in `Program.cs` or `Main()` — the application entry point that determines startup behavior. Populated by `signal-tagger.ts`.

### `scheduleExpression`, `hostedServiceType` (new — Worker)

**Added in Phase 2.** `scheduleExpression` captures detectable cron/timer intervals on `IHostedService`/`BackgroundService` implementations. `hostedServiceType` distinguishes background, scoped, or singleton service lifetimes — affects DI resolution strategy. Populated by `signal-tagger.ts`.

### `hubName`, `hubMethods` (new — SignalR)

**Added in Phase 2.** `hubName` is the hub class name (or `[HubName]` attribute value). `hubMethods` lists methods callable by clients. Signals real-time communication surface that needs special migration handling — SignalR in .NET Framework uses a different programming model from .NET Core SignalR. Populated by `signal-tagger.ts`.

### `endpointGroup`, `isMinimalApi` (new — Minimal APIs)

**Added in Phase 2.** `isMinimalApi` flags .NET 6+ `MapGet`/`MapPost`/`MapGroup` style endpoints as distinct from traditional MVC controllers. `endpointGroup` captures the `MapGroup()` prefix for grouped endpoint organization. Populated by `signal-tagger.ts` from `Program.cs` scanning.

31 fields kept (24 original + 7 new groups = 31 fields total).

---

## Summary

```
Before:  DotNetMeta = 28 fields → 24 after cuts
After:   DotNetMeta = 24 original + 20 new fields = 44 fields
Cuts:    assemblyName, connectionStringName (on AdoNetQuery), entityName, entityNamespace
New:     framework, frameworkVersion, routeTemplate, httpMethod, actionName, controllerName, filterAttributes, returnsType, componentType, renderMode, routeAttribute, cascadingParams, formTitle, isMainForm, scheduleExpression, hostedServiceType, hubName, hubMethods, endpointGroup, isMinimalApi
```

---

## Fields that were cut

### `assemblyName` (was in "Project/assembly identity" group)

**Problem:** Not documented in any AGENTS.md mapping table row. Derivable from the
project/module node's `name` field in the vast majority of cases. When the assembly
name diverges from the project folder name (e.g. `<AssemblyName>MyCompany.Web</AssemblyName>`
in a folder called `WebApp`), it still doesn't affect *understanding* — the graph
node's `id` already provides a unique identity.

**Decision:** Cut. Zero loss for documentation, architecture analysis, or business
capability extraction. upgrade-assistant can read it from the csproj directly if
needed.

---

### `connectionStringName` (was on AdoNetQuery)

**Problem:** Redundant with graph structure. The `USES_CONNECTION` edge from
AdoNetQuery → ConnectionString node already traces the relationship. The connection
string's name lives on the ConnectionString node where it belongs. In practice,
most enterprise apps use 1–2 named connection strings from config, so the field
carries almost no distinguishing signal across queries. Embedding it on every
AdoNetQuery node is noise.

**Decision:** Cut from AdoNetQuery. Keep `connectionStringName` on the ConnectionString
node (that's its identity, not a reference).

---

### `entityName`, `entityNamespace` (were on EntityType)

**Problem:** Redundant with the node's own identity fields. An EntityType node
has `id` (fully qualified, e.g. `MyApp.Models:MyApp.Models.Customer`) and
`name` (short name, e.g. `Customer`). Having `entityName` and `entityNamespace`
as separate fields duplicates what the node already carries.

**Decision:** Cut. The EntityType node's `id` and `name` are sufficient for
identification.

All cuts share the same pattern: **derivable or redundant with the graph structure**.
No cut affects the tool's ability to generate docs, analyze architecture, extract
business capabilities, or supply signals to upgrade-assistant.
