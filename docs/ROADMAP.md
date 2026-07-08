# Understand DotNet — Roadmap

> Get started right away. Each phase produces a shippable, testable outcome.
> Every checkmark is a concrete deliverable — not a vague goal.

**Naming note:** Phase 2+ references names like `WebFormsPage`, `MsBuildProject`,
`PostbackEventHandler`, `REFERENCES_PACKAGE`, etc. These are **conceptual identifiers**
from the domain model (see AGENTS.md). In the graph they are represented as structural
type + tags — not as literal NodeType/EdgeType values. The implementation builds the
parsers and extractors that detect these patterns; the graph builder then maps them
to the correct representation.

---

## Phase 0: Foundation — Done

- [x] Fork from Understand-Anything, rename all references
- [x] Pipeline, agents, dashboard, build all functional
- [x] Implemented: project-scanner, file-analyzer, architecture-analyzer, tour-builder, graph-reviewer
- [x] Core type system, Zod schemas, graph normalization, fingerprinting, staleness checks

---

## Phase 1: .NET Schema — Two-Layer Design (TypeScript only, no new deps)

**Design decision:** .NET semantics live in tags + dotNetMeta, not in NodeType/EdgeType.
NodeType stays structural (7 new generic types added). EdgeType never grows.
See AGENTS.md "The knowledge graph schema > Design principles" for rationale.

> Why not framework-specific types? The NodeType union is consumed by 15+ language
> extractors (Python, Go, Java, Rust, etc.). Adding 19 .NET-specific types pollutes
> their type system for zero benefit. Tags are additive — a Web API project has no
> webforms tags, a Blazor project will use `dotnet-blazor` tags. No schema changes
> needed for new frameworks ever.

**Deliverable:** The graph carries .NET-specific semantics through `tags` + `dotNetMeta`
without polluting `NodeType` or `EdgeType` with framework-specific values.

| # | Task | Files | Test |
|---|---|---|---|
| 1.1 | Add 7 structural types to `NodeType` union: `package`, `page`, `component`, `handler`, `binding`, `query`, `entity` | `packages/core/src/types.ts` | `npm test types` |
| 1.2 | Add `DotNetMeta` interface (flat, all-optional fields) — covers project, Web Forms, MSBuild, NuGet, config, ViewState, ADO.NET, EF, event wiring | `packages/core/src/types.ts` | compile check |
| 1.3 | Add optional `dotNetMeta?: DotNetMeta` to `GraphNode` | `packages/core/src/types.ts` | compile check |
| 1.4 | Add optional `tags?: string[]` to `GraphEdge` (enables semantic edge tagging without EdgeType pollution) | `packages/core/src/types.ts` | `npm test types` |
| 1.5 | Fix stale test in `types.test.ts:120-130` (lists 13 types instead of current 21+7=28) | `packages/core/src/types.test.ts` | `npm test types` |
| 1.6 | Update `normalize-graph.ts` prefix tables: `VALID_PREFIXES`, `TYPE_TO_PREFIX`, `PREFIX_TO_TYPE` — add entries for 7 new types (prefixes: `pkg`, `page`, `cmp`, `hdl`, `bnd`, `qry`, `ent`) | `packages/core/src/analyzer/normalize-graph.ts` | `normalizeGraph` test |
| 1.7 | Update `NodeTypeSchema` Zod enum in `schema.ts` — add 7 new values | `packages/core/src/schema.ts` | `npm test schema` |
| 1.8 | Add `DotNetMetaSchema` (Zod, `.passthrough()`) to `schema.ts` — validates shape without rejecting unknown fields | `packages/core/src/schema.ts` | `npm test schema` |
| 1.9 | Add ~15 .NET-specific aliases to `NODE_TYPE_ALIASES` (e.g. `csproj`→`module`, `aspx`→`page`, `nuget`→`package`, `sln`→`config`, `master`→`page`) | `packages/core/src/schema.ts` | `normalizeGraph` test |
| 1.10 | Add edge tags handling to `sanitizeGraph` / `autoFixGraph` / `validateGraph` — ensure tags on edges are preserved and validated | `packages/core/src/schema.ts` | `npm test schema` |

---

## Phase 2: Framework Detection + Web Forms Structural Parsers (regex, no new deps)

**Why this phase is broader than just parsers:** You can't correctly parse Web Forms until you know a project *is* Web Forms. The `framework`/`frameworkVersion` fields plus the cross-framework misclassification concern both require a framework-detection step before (or alongside) Web Forms-specific parsers. Phase 2 now includes a framework-detection task and a lightweight cross-framework signal pass, in addition to the original Web Forms parser work.

**Deliverable:** Scanning a legacy .NET project (a) correctly classifies each project/file by `framework` and `frameworkVersion`, and (b) produces structured data from `.aspx`, `.ascx`, `.master`, `.ashx`, `Web.config` for Web Forms specifically.

| # | Task | Files | Test |
|---|---|---|---|
| 2.0 | Create `framework-detector.ts` — populate `framework`/`frameworkVersion` on `DotNetProject`/relevant nodes using signals: `.csproj` SDK type (`Microsoft.NET.Sdk.Web`, `Microsoft.NET.Sdk.Razor`, etc.), TargetFramework value, presence of `System.Web` reference (→ Web Forms/old MVC candidate), presence of `.razor` files (→ Blazor), presence of `Form1.Designer.cs`-style WinForms patterns, `IHostedService`/`BackgroundService` base class usage (→ worker). Must run before/alongside 2.1–2.5 so downstream parsers know what they're looking at. | `packages/core/src/plugins/parsers/framework-detector.ts` + `registry.ts` | detect framework on a sample multi-project solution containing at least Web Forms + one other type |
| 2.1 | Create `aspx-parser.ts` — extract `<%@ Page` directives, MasterPageFile, server controls (asp:TextBox, asp:Button, etc.), ScriptManager, UpdatePanel, ContentPlaceHolder | `packages/core/src/plugins/parsers/aspx-parser.ts` + `registry.ts` | parse a sample .aspx |
| 2.2 | Create `ascx-parser.ts` — same as aspx but for user controls | `packages/core/src/plugins/parsers/ascx-parser.ts` | parse a sample .ascx |
| 2.3 | Create `master-parser.ts` — extract ContentPlaceHolders, nested masters | `packages/core/src/plugins/parsers/master-parser.ts` | parse a sample .master |
| 2.4 | Create `ashx-parser.ts` — extract IHttpHandler, WebMethod references | `packages/core/src/plugins/parsers/ashx-parser.ts` | parse a sample .ashx |
| 2.5 | Create `webconfig-parser.ts` — extract connectionStrings, httpModules, httpHandlers, membership, pages, compilation | `packages/core/src/plugins/parsers/webconfig-parser.ts` | parse a sample Web.config |
| 2.6 | Create `signal-tagger.ts` — lightweight, detection-only regex pass (not full parsers) that populates the new non-Web-Forms `DotNetMeta` fields where trivially detectable, so non-Web-Forms code is correctly tagged rather than silently mis-scanned: `controllerName`/`actionName`/`httpMethod`/`routeTemplate` from `[Route]`/`[HttpGet]` etc. attributes on classes ending in `Controller`; `componentType`/`routeAttribute` from `@page` directives in `.razor` files; `isMainForm` from `Application.Run(new X())` in `Program.cs`/`Main`; `hostedServiceType` from `IHostedService`/`BackgroundService` inheritance; `isMinimalApi`/`endpointGroup` from `MapGroup`/`app.MapGet` style calls. This is intentionally shallow — full parsing for these frameworks is out of scope until they become the active priority. | `packages/core/src/plugins/parsers/signal-tagger.ts` | tag a sample MVC controller, a sample .razor page, and a sample Program.cs with minimal API calls |
| 2.7 | Register all new parsers (2.0–2.6) in `PluginRegistry` | `packages/core/src/plugins/registry.ts` | integration test |
| 2.8 | Wire parsers into `extract-structure.mjs` so scanning a .NET project surfaces framework classification + Web Forms data | `understand-dotnet-plugin/agents/file-analyzer/extract-structure.mjs` | run scan on a real .NET solution containing Web Forms + at least one other framework, confirm no misclassification |

---

## Phase 3: Roslyn C# Extractor (new .NET tool)

**Deliverable:** Running the pipeline on a `.cs` file produces semantically accurate structured JSON — classes, methods, properties, inheritance, usings, attributes.

| # | Task | Files | Test |
|---|---|---|---|
| 3.1 | Scaffold `tools/roslyn-extractor/` — a .NET 8 console app referencing `Microsoft.CodeAnalysis.CSharp` | `tools/roslyn-extractor/roslyn-extractor.csproj` | `dotnet build` |
| 3.2 | Implement: load `.cs` file into `CSharpCompilation`, walk `SemanticModel`, extract classes, interfaces, structs, enums | `tools/roslyn-extractor/Extractor.cs` | run on a sample .cs |
| 3.3 | Implement: extract methods (name, params, return type, line range), properties, fields | `tools/roslyn-extractor/Extractor.cs` | verify output JSON |
| 3.4 | Implement: extract `using` directives, namespace declarations | `tools/roslyn-extractor/Extractor.cs` | verify output |
| 3.5 | Implement: extract inheritance chain (`BaseType`, `Interfaces`) | `tools/roslyn-extractor/Extractor.cs` | verify output |
| 3.6 | Implement: extract attributes on types and methods | `tools/roslyn-extractor/Extractor.cs` | verify output |
| 3.7 | Output conforms to `StructuralAnalysis` interface (`types.ts:169`) — produce JSON to stdout | `tools/roslyn-extractor/Extractor.cs` `Program.cs` | pipeline integration test |
| 3.8 | Create `roslyn-extractor-plugin.ts` — Node.js wrapper that spawns the .NET tool and parses its stdout | `packages/core/src/plugins/extractors/roslyn-extractor.ts` | `npm test roslyn` |
| 3.9 | Register Roslyn extractor in `PluginRegistry`, deprioritize tree-sitter C# extractor | `packages/core/src/plugins/registry.ts` | run scan with Roslyn output |

---

## Phase 4: Event Wiring & ViewState (Roslyn-powered)

**Deliverable:** The graph shows which server controls are wired to which event handlers, and which properties use ViewState.

| # | Task | Files | Test |
|---|---|---|---|
| 4.1 | Detect event handler methods (`Button_Click`, `GridView_RowCommand`, `Page_Load`) — match naming convention + `Handles` / `OnClick` attributes | `tools/roslyn-extractor/EventWireDetector.cs` | verify on sample |
| 4.2 | Read `.aspx.designer.cs` — extract `protected` field declarations matching control IDs in markup | `tools/roslyn-extractor/DesignerFileResolver.cs` | pair with .aspx |
| 4.3 | Resolve partial class pairs — match `.aspx.cs` <-> `.aspx.designer.cs` via partial class name | `tools/roslyn-extractor/PartialClassResolver.cs` | verify merge |
| 4.4 | Detect ViewState reads (`ViewState["key"]`) and writes — map to property names | `tools/roslyn-extractor/ViewStateDetector.cs` | verify on sample |
| 4.5 | Emit `PostbackEventHandler` + `ViewStateBinding` graph edges from Roslyn output | `tools/roslyn-extractor/Extractor.cs` | integration test |

---

## Phase 5: MSBuild & NuGet Analysis

**Deliverable:** The graph shows project references, NuGet packages, target frameworks, and solution structure.

| # | Task | Files | Test |
|---|---|---|---|
| 5.1 | Create `.csproj` parser — extract `TargetFramework(s)`, `PackageReference`, `ProjectReference`, `OutputType` | `packages/core/src/plugins/parsers/csproj-parser.ts` | parse sample |
| 5.2 | Create `.sln` / `.slnx` parser — extract project list, solution configs | `packages/core/src/plugins/parsers/sln-parser.ts` | parse sample |
| 5.3 | Create `packages.config` parser — extract package id, version, targetFramework | `packages/core/src/plugins/parsers/packages-config-parser.ts` | parse sample |
| 5.4 | Create `Directory.Build.props` parser — extract common MSBuild properties, CentralPackageVersions | `packages/core/src/plugins/parsers/dir-build-props-parser.ts` | parse sample |
| 5.5 | Emit `MsBuildProject`, `SolutionFile`, `NuGetPackage` graph nodes + `REFERENCES_PACKAGE`, `PART_OF_SOLUTION` edges | `packages/core/src/plugins/parsers/` + `graph-builder.ts` | integration test |

---

## Phase 6: Graph Quality — Web.config Transforms & Master Chain

**Deliverable:** The graph passes AGENTS.md "Graph quality checks" section.

| # | Task | Files | Test |
|---|---|---|---|
| 6.1 | Implement Web.config transform merging (base + `Web.*.config` transforms → effective config) | `packages/core/src/plugins/parsers/webconfig-parser.ts` | verify merged output |
| 6.2 | Implement master page chain resolution (walk `MasterPageFile` directives up the chain) | `tools/roslyn-extractor/` + `graph-builder.ts` | verify chain |
| 6.3 | Wire all Phase 6 quality checks into `graph-reviewer` agent | `understand-dotnet-plugin/agents/graph-reviewer/graph-reviewer.md` | run review |

---

## Future

- .NET Framework → .NET migration assessment (`HttpContext` → `IHttpContextAccessor`, etc.)
- Dashboard: assembly dep graph, NuGet tree, migration heatmap
- Blazor/Razor component graph
- VB.NET / F# language support
- Azure DevOps pipeline integration
- Source Generators analysis

---

*Timeline note: Phases 1–2 require only TypeScript. Phase 3 introduces a .NET toolchain dependency.
Start with Phase 1 — it ships something visible immediately.*
