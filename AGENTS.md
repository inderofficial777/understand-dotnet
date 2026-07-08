# AGENTS.md

> Read this before touching the graph schema, any skill, any agent definition,
> or the file-scope logic. It governs Claude, Codex, Cursor, OpenCode, and Copilot
> equally. If anything elsewhere contradicts what's here, this wins.

---

## The mindset

Work as someone who has spent years doing .NET reverse engineering at enterprise scale
and has been burned by every trap the platform sets. That means:

- You never read a `.aspx.cs` file without also reading its `.aspx.designer.cs`.
  They're a partial class — one without the other is incomplete.
- You never treat a base `Web.config` as the effective config. Transforms change it
  per environment and the base file is almost never what actually runs in production.
- You know that ViewState being absent from a page directive attribute is not the same
  as it being off. The default is on.
- You know `System.Web` in a using directive is the clearest hard migration signal
  you'll ever see. It doesn't port to .NET 8+. It's not a warning, it's a wall.
- You fetch official Microsoft docs before asserting facts about specific APIs.
  Training data for legacy .NET is wrong often enough that guessing is not acceptable.

---

## What this tool is and is not

**Is:** A .NET codebase understanding engine. It reads a repository and produces a
knowledge graph, documentation, and a visual dashboard.

**Is not:** A migration tool, an upgrade planner, a code transformer, or a test
generator. Those live in upgrade-assistant, which consumes this tool's output.
Do not add transformation or planning logic here.

The graph produced here is meant to be good enough for:
- Documentation generation
- Architecture analysis
- Business capability extraction

When upgrade-assistant needs to understand a codebase, it calls this tool and reads
the graph. The boundary is clean. Keep it that way.

---

## Files this tool analyzes

### Analyzed — routed through the extraction pipeline

**.NET project structure**

| File | Parser | What we want |
|---|---|---|
| `.cs` | Roslyn (mandatory) | Types, methods, events, using directives, base classes, ViewState access, SQL call sites |
| `.csproj` / `.vbproj` | Structural XML | SDK style vs legacy, TargetFramework, PackageReference vs packages.config, OutputType |
| `.sln` | Structural text | Project list, build configs, project-to-project references |
| `.slnx` | Structural XML | Same as .sln, newer format |
| `Directory.Build.props` | Structural XML | Inherited MSBuild properties that affect all projects |
| `Directory.Packages.props` | Structural XML | Central package version management |
| `packages.config` | Structural XML | Legacy NuGet package list |
| `NuGet.config` | Structural XML | Feed sources |
| `global.json` | JSON | SDK version pinning |

**ASP.NET Web Forms — highest priority, most complexity**

| File | Parser | What we want |
|---|---|---|
| `.aspx` | Structural HTML + regex | Page directive attributes, server control tree, ScriptManager, UpdatePanel, ContentPlaceHolder references |
| `.aspx.cs` | Roslyn | Event handlers, Page_Load, ViewState access patterns, code-behind class |
| `.aspx.designer.cs` | Roslyn | Control field declarations — required for complete partial-class resolution |
| `.ascx` | Structural HTML + regex | User control markup, exposed properties |
| `.ascx.cs` | Roslyn | User control code-behind |
| `.master` | Structural HTML + regex | Layout structure, ContentPlaceHolder IDs, ScriptManager presence |
| `.master.cs` | Roslyn | Master page code-behind |
| `.ashx` | Roslyn | IHttpHandler implementations |
| `Global.asax` | Structural text | Application lifecycle event hooks |
| `Global.asax.cs` | Roslyn | Application lifecycle code |
| `Web.config` | Structural XML | Merged effective config (base + all XDT transforms applied) |
| `Web.*.config` | Structural XML | XDT transforms — never in isolation, always merged with base |

**Related technologies**

| File | Parser | What we want |
|---|---|---|
| `.sql` | Structural SQL | Stored procs, views, schema — flag inline SQL patterns in code |
| `.js` | Tree-sitter | Only files referenced from .aspx or .master, or registered via ScriptManager |
| `.ts` | Tree-sitter | Only files in src/ adjacent to a .csproj |
| `.css` / `.scss` / `.less` | Structural regex | Only files referenced from .aspx or .master |
| `*.resx` | Structural XML | Localization resource keys |
| `*.edmx` | Structural XML | Entity Framework designer model |
| `*.dbml` | Structural XML | LINQ-to-SQL designer model |
| `*.wsdl` / `*.xsd` | Structural XML | Service contracts |
| `Dockerfile` | Structural text | Base image, ports — containerization signal |
| `*.yml` / `*.yaml` | Structural YAML | CI/CD pipeline shape, Azure DevOps stages |

### Detected but not analyzed

Recorded in the scan manifest with a tag. Never routed into extraction or the graph.
The record exists so a future extension (VB.NET support, F# support, cross-language
analysis) can add analysis without re-scanning the repo.

| What | Tag |
|---|---|
| `.py` | `LANG_PYTHON` |
| `.go` | `LANG_GO` |
| `.java` | `LANG_JAVA` |
| `.rb` | `LANG_RUBY` |
| `.rs` | `LANG_RUST` |
| `.php` | `LANG_PHP` |
| `.vb` | `LANG_VB` (future: VB.NET support) |
| `.fs` | `LANG_FSHARP` (future: F# support) |
| `*.min.js` / `*.min.css` | `MINIFIED_ASSET` |
| `*.dll` / `*.exe` / `*.pdb` | `COMPILED_BINARY` |
| `package-lock.json` / `yarn.lock` / `pnpm-lock.yaml` | `LOCK_FILE` |

### Skipped entirely

Don't descend into these. Don't log individual files inside them.

- `node_modules/`
- `bin/` and `obj/`
- `.vs/`
- `packages/` (NuGet restore output — not packages.config itself)
- Image and font files when not referenced from markup

---

## Parser rules

### Roslyn handles all C# semantic analysis — no exceptions

Roslyn gives you compiler-grade facts. Tree-sitter gives you syntax approximations.
They are not interchangeable for the things that matter in a .NET codebase.

Use Roslyn for:
- Which method a markup control actually calls, resolved across partial classes
- ViewState key access traced through properties and methods
- Which `System.Web` types are actually used and where
- The real inheritance chain of a page class, not just what's written on one line
- Which NuGet package APIs are called at specific sites
- ADO.NET vs EF vs LINQ-to-SQL, distinguished by actual type usage

Use Tree-sitter for:
- Deciding whether a file is worth sending to Roslyn at all
- Non-C# files where Roslyn doesn't apply
- Rough symbol counts for batch sizing

Never use Tree-sitter as a replacement for Roslyn on a `.cs` file that will produce
graph nodes. The resulting graph will look plausible and be subtly wrong in exactly
the ways that matter downstream.

**Roslyn integration: Approach A (settled)**

Roslyn integrates via `RoslynPlugin` implementing `AnalyzerPlugin`, registered in the plugin registry after `TreeSitterPlugin` to override the `csharp` language mapping. C# files go through Roslyn instead of tree-sitter, inside the existing plugin-dispatch flow (`registry.analyzeFile()`).

An alternative approach (standalone `extract-roslyn.mjs` script with post-hoc enrichment merge) was considered and rejected: it would create duplicate dispatch paths for C# semantic data (plugin dispatch + bolt-on enrichment), making the architecture harder to reason about and maintain. One integration path per language, not two.

### LLM agents read structured data, not source files

The extraction pipeline turns source into typed JSON. That JSON is what LLM agents
receive. Agents do not read `.cs` files, `.aspx` files, or any source directly.
This keeps prompts auditable, reproducible, and small.

---

## How each file gets processed

Every file the scanner finds goes through this decision tree in order:

```
1. Is this path inside a skip directory (bin/, obj/, node_modules/, .vs/, packages/)?
   Yes → ignore, don't log, don't descend

2. Is the extension in the "detected but not analyzed" list?
   Yes → write the LANG_* or other tag to the manifest, stop

3. Is the extension in the analyzed list?
   No  → write UNKNOWN_EXTENSION to manifest, stop
   Yes → continue

4. Is it a .cs file?
   Yes → Roslyn extractor
   No  → appropriate structural parser per the table above

5. Did the parser produce usable output?
   No  → write PARSE_FAILED to manifest, stop
   Yes → continue

6. Did extraction produce anything graph-relevant?
   No  → write ANALYZED_NO_NODES, stop
   Yes → emit extraction JSON with confidence scores
```

---

## The knowledge graph schema

### Design principles

The graph uses a **two-layer representation** to keep the type system stable across
all frameworks while preserving .NET-specific semantics:

| Layer | What | Where it lives | Changes when adding a new framework |
|---|---|---|---|
| Structural | Framework-agnostic type (28 values) | `GraphNode.type` | Never — all frameworks reuse these |
| Semantic | Framework identity + concept tags | `GraphNode.tags` (string array) | Add new tag strings — no code changes |
| Metadata | Framework-specific fields | `GraphNode.dotNetMeta` (optional object) | Add optional fields — passthrough, no breakage |

The sections below list the **conceptual .NET domain model** — the entities we want
to extract and connect. The mapping table in "How the graph represents these" shows
how each concept maps to structural type + tags + dotNetMeta.

Rationale:
- Adding 19 framework-specific types to `NodeType` would bloat a union consumed
  by 15+ language extractors (Python, Go, Java, Rust, etc. — all exist in this repo)
  and require `normalizeNodeId` prefix tables to grow for every framework
- Tags are additive. A .NET Framework Web API project has no `dotnet-webforms` or
  `viewstate` tags — they simply don't appear. Zero pollution.
- Adding Blazor, WPF, WinForms, MAUI, or Xamarin later requires no changes to
  `NodeType`, `EdgeType`, `schema.ts` Zod enums, or `normalize-graph.ts` prefix tables.
  Just new tags in `GraphNode.tags`.

### Node types — conceptual domain model

These are first-class .NET concepts the pipeline extracts. They are **not** the
final GraphNode.type values — see the mapping below for how each maps.

```
SolutionFile          — .sln or .slnx, root of the project dependency graph
MsBuildProject        — .csproj, with SDK style, TargetFramework, package mode
NuGetPackage          — package id, version, deprecation status, framework compat
WebFormsPage          — the .aspx + .aspx.cs pair as a single unit
WebFormsUserControl   — .ascx + .ascx.cs pair
MasterPage            — .master + .master.cs, the layout template
HttpHandler           — .ashx IHttpHandler implementation
CodeBehindClass       — C# class that inherits System.Web.UI.Page or Control
ViewStateBinding      — a specific ViewState["key"] read or write with key name
PostbackEventHandler  — a method wired to a server control event
UpdatePanel           — a partial-postback region with its trigger configuration
ScriptManagerRef      — ScriptManager or ScriptManagerProxy control on a page
WebConfig             — the effective merged Web.config for an environment
ConnectionString      — a named connection string with its provider type
HttpModule            — a registered IHttpModule
HttpHandlerReg        — a registered IHttpHandler in Web.config
MembershipProvider    — ASP.NET Membership, Role, or Profile provider config
FormsAuthConfig       — forms authentication configuration block
AdoNetQuery           — a SqlCommand or SqlDataAdapter call site
EntityType            — an EF 6 or LINQ-to-SQL mapped entity class
StoredProcRef         — a stored procedure referenced from code or a .sql file
MvcController         — a class inheriting `Controller` with action methods and route attributes
WebApiController      — a class inheriting `ApiController` with HTTP verb attributes
BlazorComponent       — a .razor component with @page, @layout, or shared usage
WinFormsForm          — a Form class with design-time surface and Application.Run entry
WorkerService         — an IHostedService or BackgroundService implementation
SignalRHub            — a Hub class with client-callable methods
MinimalApiEndpoint    — a .NET 6+ minimal API endpoint defined via MapGet/MapPost/MapGroup
```

### How the graph represents these

Every `GraphNode` carries:

- `type`: one of 28 structural, framework-agnostic values (see below)
- `tags`: framework-specific labels that enable filtering, grouping, and styling
- `dotNetMeta` (optional): .NET-specific typed metadata with all optional fields

Mapping from conceptual concept to graph representation:

| Concept | `type` (structural) | `tags` (framework) | `dotNetMeta` fields |
|---|---|---|---|
| SolutionFile | `config` | `["dotnet-solution"]` | — |
| MsBuildProject | `module` | `["dotnet-msbuild"]` | sdkStyle, targetFramework, outputType |
| NuGetPackage | `package` | `["dotnet-nuget"]` | packageId, packageVersion, isDeprecated, latestStableVersion, targetFrameworkCompatibility |
| WebFormsPage | `page` | `["dotnet-webforms"]` | markupFile, codeBehindFile, masterPage, viewStateEnabled |
| WebFormsUserControl | `component` | `["dotnet-webforms", "user-control"]` | markupFile, codeBehindFile |
| MasterPage | `page` | `["dotnet-webforms", "master"]` | markupFile, codeBehindFile |
| HttpHandler | `handler` | `["dotnet-webforms", "http-handler"]` | — |
| CodeBehindClass | `class` | `["dotnet-webforms", "code-behind"]` | namespace, markupFile |
| ViewStateBinding | `binding` | `["dotnet-webforms", "viewstate"]` | viewStateKey, viewStateAccessType, enclosingMethod |
| PostbackEventHandler | `handler` | `["dotnet-webforms", "postback"]` | controlId, eventName, handlerName |
| UpdatePanel | `component` | `["dotnet-webforms", "update-panel"]` | — |
| ScriptManagerRef | `component` | `["dotnet-webforms", "script-manager"]` | — |
| WebConfig | `config` | `["dotnet-webconfig"]` | configEnvironment, authMode, customErrorsMode |
| ConnectionString | `config` | `["dotnet-connection-string"]` | connectionStringName |
| HttpModule | `handler` | `["dotnet-http-module"]` | — |
| HttpHandlerReg | `handler` | `["dotnet-http-handler"]` | — |
| MembershipProvider | `config` | `["dotnet-membership"]` | — |
| FormsAuthConfig | `config` | `["dotnet-forms-auth"]` | — |
| AdoNetQuery | `query` | `["dotnet-adonet"]` | sqlText |
| EntityType | `entity` | `["dotnet-ef"]` | — |
| StoredProcRef | `query` | `["dotnet-sproc"]` | sqlText |
| MvcController | `class` | `["dotnet-mvc"]` | controllerName, actionName, httpMethod, routeTemplate, filterAttributes, returnsType |
| WebApiController | `class` | `["dotnet-webapi"]` | controllerName, actionName, httpMethod, routeTemplate, filterAttributes, returnsType |
| BlazorComponent | `component` | `["dotnet-blazor"]` | componentType, renderMode, routeAttribute, cascadingParams |
| WinFormsForm | `page` | `["dotnet-winforms"]` | formTitle, isMainForm, designerFile |
| WorkerService | `service` | `["dotnet-worker"]` | scheduleExpression, hostedServiceType |
| SignalRHub | `handler` | `["dotnet-signalr"]` | hubName, hubMethods |
| MinimalApiEndpoint | `endpoint` | `["dotnet-minimal-api"]` | endpointGroup, isMinimalApi |

Framework identity fields (`framework`, `frameworkVersion`) are set on `module` (project-level) nodes via the `["dotnet-msbuild"]` tag path. They serve as root-level classification that determines which framework-specific guidance (MVC, Web API, Web Forms, etc.) downstream agents load.

The 28 structural `GraphNode.type` values:

```
file  function  class  module  concept      — code-level
config  document  service  table  endpoint  — non-code
pipeline  schema  resource                   — infrastructure
domain  flow  step                           — domain
article  entity  topic  claim  source        — knowledge
package  page  component  handler            — .NET-added (generic)
binding  query  entity                       — .NET-added (generic)
```

`page`, `component`, `handler`, `package`, `binding`, `query`, `entity`
are generic enough that no language or framework looks wrong using them.
They never need to grow — all framework specificity lives in tags.

### Edge types — conceptual domain model

These are .NET-specific semantic relationships the pipeline resolves:

```
PART_OF_SOLUTION      — MsBuildProject → SolutionFile
REFERENCES_PROJECT    — MsBuildProject → MsBuildProject
REFERENCES_PACKAGE    — MsBuildProject → NuGetPackage
CODE_BEHIND_OF        — CodeBehindClass → WebFormsPage | UserControl | MasterPage
HANDLES_EVENT         — PostbackEventHandler → (controlId, eventName)
READS_VIEWSTATE       — method or property → ViewStateBinding
WRITES_VIEWSTATE      — method or property → ViewStateBinding
USES_MASTER           — WebFormsPage → MasterPage
USES_MASTER_NESTED    — MasterPage → MasterPage (nested master pages)
CONTAINS_CONTROL      — page or master → UpdatePanel | ScriptManagerRef | ...
REGISTERED_IN         — HttpModule | HttpHandlerReg → WebConfig
USES_CONNECTION       — AdoNetQuery | EntityType → ConnectionString
CALLS_SPROC           — AdoNetQuery → StoredProcRef
PLACED_IN             — WebFormsUserControl → WebFormsPage
```

In the graph, every edge uses one of the 35 existing structural `EdgeType` values.
The .NET-specific semantics above are carried in the edge's `tags` field.
No new EdgeType values are ever added for framework-specific concepts.

| Conceptual edge | Structural EdgeType | Edge tags |
|---|---|---|
| PART_OF_SOLUTION | `contains` | `["dotnet-solution"]` |
| REFERENCES_PROJECT | `depends_on` | `["dotnet-msbuild"]` |
| REFERENCES_PACKAGE | `depends_on` | `["dotnet-nuget"]` |
| CODE_BEHIND_OF | `implements` | `["dotnet-webforms", "code-behind"]` |
| HANDLES_EVENT | `subscribes` | `["dotnet-webforms", "postback"]` |
| READS_VIEWSTATE | `reads_from` | `["dotnet", "viewstate"]` |
| WRITES_VIEWSTATE | `writes_to` | `["dotnet", "viewstate"]` |
| USES_MASTER | `depends_on` | `["dotnet-webforms", "master-page"]` |
| USES_MASTER_NESTED | `depends_on` | `["dotnet-webforms", "master-page", "nested"]` |
| CONTAINS_CONTROL | `contains` | `["dotnet-webforms", "server-control"]` |
| REGISTERED_IN | `configures` | `["dotnet", "http-module"]` |
| USES_CONNECTION | `depends_on` | `["dotnet", "connection-string"]` |
| CALLS_SPROC | `calls` | `["dotnet", "stored-procedure"]` |
| PLACED_IN | `contains` | `["dotnet-webforms", "user-control"]` |

This means a .NET Framework Web API project simply has no edges tagged
`dotnet-webforms` or `viewstate` — those tags never appear. No edge type
pollution, no schema bloat, no false positives.

### Confidence scoring

Every node and edge carries a `confidence` value between 0.0 and 1.0.

| Situation | Effect on confidence |
|---|---|
| Roslyn resolved full semantic binding | 1.0 base |
| designer.cs missing for a code-behind pair | −0.2 |
| Partial class split not fully resolved | −0.3 |
| Structural parser result (not Roslyn) | 0.7 ceiling |
| LLM-annotated, no structural backing | 0.6 ceiling |
| Assumption made with no supporting evidence | −0.3 additional |

Never silently upgrade a confidence score. Lower it when uncertain.
Never raise it without new evidence. Nodes below 0.7 go into the dashboard
review queue — they're signals to surface, not errors to suppress.

---

## Writing skills

Skills live in `.opencode/skills/<name>/SKILL.md` and are mirrored in
`.claude/skills/<name>/SKILL.md` for Claude Code compatibility.

### Frontmatter every skill needs

```yaml
---
name: kebab-case-matching-the-folder-name
description: |
  One sentence on what this skill does, followed by the .NET-specific terms
  that should cause an agent to load it. Keep this under 1024 characters total.
  Front-load the trigger words — agents may see truncated descriptions.
license: MIT
compatibility: opencode, claude, cursor, copilot, codex
metadata:
  domain: dotnet-understanding
  pipeline-stage: scanner | extractor | graph-builder | analyzer | doc-agent
  parser-dependency: roslyn | tree-sitter | structural | none
  dotnet-surface: webforms | mvc | core | nuget | msbuild | sql | all
---
```

### Rules for skill content

**Stay under 500 lines.** If a skill is getting long, move reference material to
`references/` and load it conditionally. Example: "Load `references/webforms-lifecycle.md`
only when analyzing a class that inherits from `System.Web.UI.Page`."

**One job per skill.** ViewState analysis and NuGet deprecation assessment are two
different skills. Don't combine them because they happen to run on the same file.

**Skills read structured extraction JSON, not source files.** If your skill says
"open the file at this path and read it", redesign it. The extractor already did
the reading. The skill reasons over what the extractor found.

**No generic language patterns.** Python import analysis, Go module detection, Java
classpath inspection — none of that belongs here. The language classifier handles
non-.NET file detection. Skills handle .NET analysis.

**Include a Gotchas section** with non-obvious .NET behavior relevant to that skill's
job. See the section below for the seed list.

**Include an explicit output schema** for any skill that emits graph nodes:

```markdown
## Output

Return a single JSON object. Do not wrap it in markdown code fences.

{
  "nodeType": "WebFormsPage",
  "id": "<assembly>:<namespace>.<className>",
  "markupFile": "relative/path/Default.aspx",
  "codeBehindFile": "relative/path/Default.aspx.cs",
  "masterPage": "<node id or null>",
  "viewStateEnabled": true,
  "postbackHandlers": [
    { "controlId": "btnSave", "event": "Click", "handler": "btnSave_Click" }
  ],
  "updatePanels": [],
  "confidence": 0.95,
  "confidenceNotes": "designer.cs resolved, full partial class merge successful"
}

- Do not invent bindings. If you can't confirm something from the extraction data, omit it.
- Set confidence below 0.8 if the partial class is unresolved, markup is missing,
  or designer.cs wasn't found.
- confidenceNotes is required whenever confidence is below 1.0.
```

### Skills to build, in order

```
scanner          — file walking, skip rules, classification table
classifier       — extension → node type + parser assignment
roslyn-extractor — what Roslyn emits, the output shape per file type
webforms         — markup extraction: page directive, control tree, master refs
msbuild          — project and solution parsing, SDK vs legacy detection
web-config       — Web.config parsing with XDT transform merging
nuget            — packages.config + PackageReference + deprecation lookup
graph-builder    — node and edge construction, cross-file resolution, confidence rules
system-web       — System.Web API surface enumeration and usage mapping
doc-agent        — documentation generation from the annotated graph
```

---

## Things that will trip you up

Add new entries here whenever something required human correction during a session.

**Web Forms partial classes are always split across two files.**
The `.aspx.cs` has the logic. The `.aspx.designer.cs` has the control field
declarations. You need both to resolve event handler bindings. A `WebFormsPage` node
built without the designer file will be missing control references and will have silent
gaps in its `HANDLES_EVENT` edges.

**ViewState is on by default.**
The absence of `EnableViewState="false"` in a page directive means ViewState is active.
Don't treat absence as unknown — treat it as confirmed enabled.

**A ScriptManager on the master page owns the partial-postback graph for every child page.**
UpdatePanels on child pages participate in partial rendering automatically when
`ScriptManager.EnablePartialRendering` is true (which is the default). You can't look
at a page in isolation and conclude it has no AJAX behavior. Check the master page first.

**AutoEventWireup defaults to true.**
`Page_Load`, `Page_Init`, `Page_PreRender` are wired automatically without any explicit
event subscription in code when AutoEventWireup is not explicitly set to false. A method
named `Page_Load` in a code-behind class is wired to the load event even if you see no
`+= Page_Load` anywhere.

**Base Web.config is never the effective config.**
`Web.Debug.config` and `Web.Release.config` use XDT transforms that add, replace, or
remove elements. The effective config for any environment is the merge result. Always
resolve transforms before extracting connection strings, auth config, or machineKey.

**packages.config and PackageReference can both be present in the same solution.**
Partially migrated repos are real and common. Both files need to be scanned or you will
miss packages.

**Package version is not the same as API surface actually used.**
A reference to `EntityFramework 6.4.4` tells you the package is referenced. It does not
tell you which EF APIs the code calls. Roslyn tells you that. The distinction matters
enormously for assessing upgrade complexity.

**`System.Web` is a hard blocker, not a soft warning.**
Any class with `using System.Web` cannot run on .NET 8+ without a rewrite. Record every
call site. Don't soften this in annotations — it needs to be prominent.

**SDK-style and legacy project files are fundamentally different.**
SDK-style projects (`<Project Sdk="Microsoft.NET.Sdk">`) use glob includes by default
and carry most settings inline. Legacy projects list every file explicitly and have a
`ToolsVersion` attribute. The extractor needs to handle them differently.

**`<customErrors mode="Off">` is a security misconfiguration, not just a config value.**
Flag it explicitly in the graph. Same with `<machineKey>` using publicly documented or
default key values — this is the ViewState injection attack surface and needs to surface
clearly in any audit output.

---

## References to fetch before reasoning

Don't rely on training memory for specific API behavior, configuration attributes,
or NuGet package compatibility. Fetch these instead:

- .NET API reference — `https://learn.microsoft.com/en-us/dotnet/api/<Namespace.Type>`
- ASP.NET Web Forms — `https://learn.microsoft.com/en-us/aspnet/web-forms/`
- MSBuild reference — `https://learn.microsoft.com/en-us/visualstudio/msbuild/msbuild-reference`
- NuGet package info — `https://www.nuget.org/packages/<package-id>` (Frameworks tab)
- Breaking changes — `https://learn.microsoft.com/en-us/dotnet/core/compatibility/`
- .NET support lifecycle — `https://dotnet.microsoft.com/en-us/platform/support/policy`

When you fetch a non-obvious fact, store it in `references/dotnet-api-facts.md` with
the source URL and the date. This prevents the same lookup being needed again next session.

---

## Agent stage boundaries

Agents that cross these boundaries produce errors that compound and become untraceable.

| Agent | Takes in | Puts out | Hard limits |
|---|---|---|---|
| scanner | file system paths | scan-manifest.json | no file reading, no LLM |
| batcher | scan manifest | ordered batch list | no file reading, no LLM |
| extractor | raw files (per manifest routing) | extractions/*.json | no LLM, no graph writes |
| graph-builder | extraction JSONs | knowledge-graph.json | no file I/O, no LLM |
| analyzer | graph node JSON | analysis-annotations.json | no graph structure changes, no file parsing |
| doc-agent | enriched graph + annotations | docs/ | no file parsing, no graph writes |

---

## Graph quality checks

The graph isn't ready to hand off until all of these pass:

1. Every postback handler (`Button_Click`, `GridView_RowCommand`, etc.) is a
   `PostbackEventHandler` edge with a confirmed `controlId`.

2. No `WebFormsPage` node exists without both its markup file and code-behind resolved.
   Designer.cs presence is reflected in `confidence`.

3. Every page's full master page chain is resolved, including nested masters.
   No dangling `USES_MASTER` edge.

4. Every `ViewState["key"]` access site — read or write — is a `ViewStateBinding` node.

5. Every `NuGetPackage` node carries `isDeprecated`, `latestStableVersion`, and
   `targetFrameworkCompatibility`.

6. Every `WebConfig` node represents the merged result of base + all XDT transforms,
   not just the base file.

7. Every `System.Web` type used in any `.cs` file is recorded in the graph.

Nodes that can't pass their relevant check must have `confidence < 0.7` and a
`confidenceNotes` field explaining why.

---

## Adding parsers

When adding new parsers (e.g., Web Forms parsers in Phase 2):

1. **Create parser class** in `packages/core/src/plugins/parsers/` implementing `AnalyzerPlugin`
2. **Create language config** in `packages/core/src/languages/configs/` (e.g., `aspx.ts`)
3. **Register parser** in `packages/core/src/plugins/parsers/index.ts` (export + `registerAllParsers()`)
4. **Register language** in `packages/core/src/languages/configs/index.ts` (import + array + export)
5. **Update test counts** in `language-registry.test.ts` and `parsers.test.ts`

**Common gotcha:** GraphEdge requires `tags: []` field (never optional). When creating edges:
```typescript
this.edges.push({
  source: fileId,
  target: funcId,
  type: "contains",
  direction: "forward",
  tags: [],  // Required — compilation fails without it
  weight: 1,
});
```

All wiring is automatic via `registerAllParsers()` — no changes needed in `extract-structure.mjs`.