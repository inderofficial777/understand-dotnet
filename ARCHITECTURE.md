# Architecture

Lock this before writing implementation code. Each phase has explicit entry criteria,
concrete deliverables, and a clear exit line. Don't start a phase until the previous
one is done.

---

## What we're building

A .NET codebase understanding engine that works three ways:

- As a plugin skill in Claude Code, Cursor, Copilot, and OpenCode
- As a CLI tool for pipelines (`npx understand-dotnet scan /path/to/repo`)
- As a library for tools that want to call it programmatically

It reads a .NET repository and produces a knowledge graph, documentation, and a
visual dashboard. That's the complete scope. Transformation, upgrade planning,
and migration execution live in upgrade-assistant, which consumes this tool's output.

The engine is built for .NET first. VB.NET and F# support can be added later —
the scanner already detects and tags those files so no re-scan is needed when
that time comes.

---

## Folder layout

```
understand-dotnet-plugin/
│
├── packages/
│   ├── core/
│   │   ├── src/
│   │   │   ├── scanner/         phase 1 — file classification
│   │   │   ├── batcher/         phase 1 — batch ordering
│   │   │   ├── extractor/       phase 2 — Roslyn + structural parsers
│   │   │   ├── graph-builder/   phase 3 — graph construction
│   │   │   ├── analyzer/        phase 4 — LLM annotation
│   │   │   └── doc-agent/       phase 5 — documentation generation
│   │   └── roslyn/
│   │       └── DotNetExtractor/ dotnet CLI tool, called as subprocess
│   │
│   └── dashboard/               phase 6 — React UI
│       └── src/
│
├── skills/                      skill definitions (plugin-facing)
│   ├── understand/
│   ├── understand-dashboard/
│   └── ...
│
├── agents/                      agent definitions
│   ├── scanner.md
│   ├── extractor.md
│   ├── graph-builder.md
│   ├── analyzer.md
│   └── doc-agent.md
│
├── src/                         skill TypeScript source
│
├── .opencode/
│   └── skills/                  OpenCode skill definitions
│
├── .claude/
│   └── skills/                  Claude Code skill definitions (mirrored)
│
├── references/
│   ├── dotnet-api-facts.md      facts fetched from official docs, with URLs + dates
│   ├── webforms-lifecycle.md    Web Forms page lifecycle reference
│   ├── webconfig-xdt.md         XDT transform syntax reference
│   ├── nuget-compat.md          known package compatibility facts
│   └── system-web-surface.md   System.Web API surface map
│
├── outputs/                     runtime outputs, gitignored
│   ├── scan-manifest.json
│   ├── extractions/
│   ├── knowledge-graph.json
│   └── analysis-annotations.json
│
└── docs/                        generated documentation (phase 5 output)
```

---

## Pipeline stages

The pipeline has six stages. Each stage has a single job and hands off to the next
through a file on disk. Stages do not call each other's code directly.

```
Scanner       reads the file system, classifies every file, writes scan-manifest.json
              no file reading beyond classification, no LLM

Batcher       reads the manifest, produces an ordered batch list
              no file reading, no LLM

Extractor     reads each file through its assigned parser
              Roslyn for .cs, structural parsers for everything else
              writes extractions/*.json
              no LLM, no graph writes

GraphBuilder  reads extraction JSONs, assembles the knowledge graph
              resolves cross-file relationships (partial classes, master chains, etc.)
              writes knowledge-graph.json
              no LLM, no file I/O

Analyzer      reads graph nodes as JSON, adds annotations
              complexity scores, upgrade risk, pattern classification
              writes analysis-annotations.json
              no graph structure changes, no file parsing

DocAgent      reads enriched graph + annotations, writes documentation to docs/
              no file parsing, no graph writes
```

The first four stages are deterministic. No LLM is involved until the Analyzer.
This matters because it means the graph can be audited, diffed, and reproduced
without any model variability.

---

## Phases

### Phase 0 — Lock the structure

Get the architecture agreed before any code is written. Changes after this phase need
a written justification and an update to this file.

Deliverables:
- `CLAUDE.md` — what the tool is, how to invoke it, build commands, gotchas
- `AGENTS.md` — graph schema, file scope, parser rules, skill standards
- `ARCHITECTURE.md` — this file
- Folder scaffold in place (empty directories with `.gitkeep`)
- Skill stub files created (frontmatter only, no body yet)
- Agent stub files created

Done when: all three docs exist and are agreed. No implementation code yet.

---

### Phase 1 — Scanner and manifest

Walk the repository. Classify every file. Write the manifest. No analysis, no LLM.

**Scanner** (`packages/core/src/scanner/`)

Input: repository root path

Steps:
1. Walk the directory tree, skipping `node_modules/`, `bin/`, `obj/`, `.vs/`, `packages/`
2. For each file, assign a status: `ANALYZE`, `DETECT_ONLY`, or `SKIP`
3. For `ANALYZE` files, assign a parser: `roslyn`, `structural-xml`, `structural-html`,
   `structural-sql`, `tree-sitter-js`, `tree-sitter-ts`, `structural-regex`, `json`
4. Estimate complexity from file size and line count
5. Write `scan-manifest.json`

Manifest shape:
```json
{
  "repoRoot": "/path/to/repo",
  "scanTimestamp": "2026-01-01T00:00:00Z",
  "summary": {
    "totalFiles": 1842,
    "toAnalyze": 634,
    "detectOnly": 128,
    "skipped": 1080
  },
  "files": [
    {
      "path": "MyApp/Orders/OrderDetail.aspx.cs",
      "extension": ".aspx.cs",
      "status": "ANALYZE",
      "parser": "roslyn",
      "estimatedComplexity": "medium",
      "sizeBytes": 4821,
      "lineCount": 142
    },
    {
      "path": "scripts/deploy.py",
      "extension": ".py",
      "status": "DETECT_ONLY",
      "manifestTag": "LANG_PYTHON"
    }
  ]
}
```

Skills needed: `scanner`, `classifier`

Done when:
- Every file in the repo appears in the manifest (except skip-directory contents)
- All `.cs`, `.aspx`, `.aspx.cs`, `.csproj`, `.sln`, `Web.config` files are `ANALYZE`
- All foreign-language files carry the right `LANG_*` tag
- Manifest is valid JSON against its schema

---

### Phase 2 — Extractor

Read each `ANALYZE` file through its assigned parser. Write one extraction JSON per file.
No graph building, no LLM.

**Roslyn extractor** (`packages/core/roslyn/DotNetExtractor/`)

This is a separate `dotnet` CLI tool. The TypeScript orchestration spawns it as a
subprocess and passes file paths via stdin or args. It emits JSON to stdout.

What Roslyn extracts from each `.cs` file:
- Type declarations: name, namespace, base type, interfaces, attributes
- Method declarations: name, signature, attributes, whether it looks like an event handler
- Event handler patterns: method names matching `ControlId_EventName`, `Page_Load`, etc.
- ViewState access: `ViewState["key"]` read and write sites with key name and enclosing method
- Using directives: every namespace imported
- `HttpContext.Current` call sites: method name and line
- ADO.NET instantiation: `SqlCommand`, `SqlDataAdapter`, `SqlConnection` with inferred SQL
- EF/LINQ-to-SQL: `DbContext`, `ObjectContext`, `DataContext` instantiation sites

What structural HTML + regex extracts from `.aspx` / `.ascx` / `.master`:
- Page/Control/Master directive: every attribute
- `MasterPageFile` reference
- All server controls with `runat="server"`: id, type, key attributes
- `<asp:ScriptManager>` and `<asp:ScriptManagerProxy>`: presence and `EnablePartialRendering`
- `<asp:UpdatePanel>`: id, `UpdateMode`, `ChildrenAsTriggers`, trigger configuration
- `<asp:ContentPlaceHolder>`: ids (master pages)
- `<asp:Content ContentPlaceHolderID="...">`: references (content pages)

What structural XML extracts from `Web.config` (always after merging transforms):
- `<connectionStrings>`: all entries
- `<system.web><authentication>`: mode, forms element
- `<system.web><machineKey>`: validation algorithm, key values (flag default/known-bad keys)
- `<system.web><httpModules>` + `<system.webServer><modules>`: all registered modules
- `<system.web><httpHandlers>` + `<system.webServer><handlers>`: all registered handlers
- `<system.web><membership>`, `<roleManager>`, `<profile>`: provider configs
- `<system.web><customErrors>`: mode (flag `Off` explicitly)
- `<appSettings>`: all key/value pairs

Extraction output shape (example for `.aspx.cs`):
```json
{
  "sourceFile": "MyApp/Orders/OrderDetail.aspx.cs",
  "parser": "roslyn",
  "extractedAt": "2026-01-01T00:00:00Z",
  "types": [
    {
      "name": "OrderDetail",
      "namespace": "MyApp.Orders",
      "baseType": "BasePage",
      "resolvedBaseChain": ["BasePage", "System.Web.UI.Page"],
      "usingDirectives": ["System.Web", "System.Web.UI", "System.Data.SqlClient"],
      "methods": [
        {
          "name": "Page_Load",
          "isEventHandler": true,
          "eventPattern": "lifecycle",
          "viewStateReads": [],
          "viewStateWrites": [],
          "httpContextCurrentRefs": 0,
          "adoNetRefs": []
        },
        {
          "name": "btnSave_Click",
          "isEventHandler": true,
          "eventPattern": "postback",
          "inferredControlId": "btnSave",
          "inferredEvent": "Click"
        }
      ]
    }
  ]
}
```

Skills needed: `roslyn-extractor`, `webforms`, `msbuild`, `web-config`, `nuget`, `framework-detector`

Done when:
- Every `ANALYZE` file has a corresponding extraction JSON
- `.aspx.cs` and `.aspx.designer.cs` files produce a single merged extraction
- Every `Web.config` extraction represents the merged effective config
- Every project node carries correct `framework`/`frameworkVersion` classification
- No misclassifications on a mixed-framework test solution (Web Forms + MVC/Web API/Blazor/WinForms/Worker/Minimal API)
- End-to-end integration test passes: scanning a Web Forms project produces graph nodes with populated `dotNetMeta` containing real semantic values (not just intermediate parser JSON)
- No LLM calls were made

**Note:** The graph schema extensions (new NodeType values: `package`, `page`, `component`, `handler`, `binding`, `query`, `entity`; DotNetMetaSchema validation; prefix tables; two-layer design) are part of this Phase 2 work, not a separate earlier phase. They enable the extraction pipeline to produce structured graph output with .NET semantic metadata.

---

### Phase 3 — Graph builder

Consume all extraction JSONs. Build the knowledge graph. Resolve cross-file
relationships. Everything deterministic, no LLM.

Resolution order matters:

1. **Project graph** — `SolutionFile` → `MsBuildProject` → `NuGetPackage`
2. **Page inventory** — match `.aspx` markup to `.aspx.cs` + `.aspx.designer.cs` → `WebFormsPage` nodes
3. **Master page chains** — resolve `MasterPageFile` references recursively → `USES_MASTER` edges
4. **Control binding** — match designer.cs field declarations to markup control IDs,
   confirm handler targets → `PostbackEventHandler` nodes + `HANDLES_EVENT` edges
5. **ViewState surface** — collect all `ViewState["key"]` sites → `ViewStateBinding` nodes
6. **Config nodes** — `WebConfig`, `ConnectionString`, `HttpModule`, `HttpHandlerReg`,
   `MembershipProvider` from config extractions
7. **Package enrichment** — fetch NuGet.org metadata for each package: deprecation status,
   latest stable version, framework compatibility

Skills needed: `graph-builder`

Done when:
- `knowledge-graph.json` validates against the schema
- All seven graph quality checks in `AGENTS.md` pass
- Every node with `confidence < 0.7` has a `confidenceNotes` field
- Low-confidence node list generated for human review

---

### Phase 4 — Analyzer

LLM agents receive graph nodes as JSON and add annotations. No source files, no graph
structure changes — annotations only.

What gets annotated:
- `WebFormsPage` nodes: `complexityScore` (1–10), `upgradeRisk` (low/medium/high/critical),
  `businessCapability` (inferred function), `patterns` (God Page, Repository, etc.)
- `NuGetPackage` nodes: upgrade classification (green/amber/red), migration path notes
- `System.Web` usage: each call site mapped to its migration task category

Output lands in `analysis-annotations.json`, separate from the graph. The graph is
stable after phase 3 and doesn't change.

Skills needed: `system-web`, extended `webforms` and `nuget` skills

Done when:
- All `WebFormsPage` nodes have `complexityScore` and `upgradeRisk`
- All `NuGetPackage` nodes have an upgrade classification
- All `System.Web` call sites have migration task annotations

---

### Phase 5 — Doc agent

Consume the enriched graph and annotations. Write documentation to `docs/`.
No source file reading, no graph changes.

Outputs:
- `docs/architecture-overview.md` — system topology, project map, tech stack
- `docs/module-inventory.md` — every Web Forms page with complexity and business capability
- `docs/dependency-analysis.md` — NuGet packages, upgrade risk, EOL signals
- `docs/system-web-usage.md` — complete System.Web API surface with call site counts
- `docs/upgrade-complexity-summary.md` — aggregate complexity estimate across the codebase

Every claim in the docs must be traceable to a graph node or annotation.

Skills needed: `doc-agent`

Done when: docs cover all five areas, contain no raw source code, and have been
reviewed by a human before being passed to any downstream tool.

---

### Phase 6 — Dashboard

React UI over `knowledge-graph.json` and `analysis-annotations.json`.

Key views:
- **Graph explorer** — interactive node and edge visualization
- **Review queue** — nodes with `confidence < 0.7`, grouped by type, showing `confidenceNotes`
- **Upgrade risk map** — pages colored by `upgradeRisk`
- **System.Web surface** — all detected call sites
- **Package status** — NuGet packages with deprecation and compatibility signals
- **Config audit** — WebConfig nodes with security flags surfaced prominently

Done when: dashboard loads from a configurable path, review queue is filterable,
no hardcoded data anywhere.

---

## What doesn't belong here

- Code transformation or rewriting
- Migration plan generation
- Behavioral snapshot creation
- Test generation
- Post-migration verification

All of those live in upgrade-assistant. That tool calls this one and reads the graph.
Adding any of those concerns here breaks the clean boundary that makes both tools
maintainable.