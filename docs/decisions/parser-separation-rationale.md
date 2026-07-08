# Parser Separation: Why 7 Parsers Instead of 1

**Decision Date:** 2026-07-07  
**Status:** Active  
**Supersedes:** None

## Context

Phase 2 of the understand-dotnet engine requires parsing multiple .NET file types to extract Web Forms architecture and detect other framework signals. The implementation plan calls for 7 separate parser files (tasks 2.0–2.6):

1. `framework-detector.ts` — project-level framework classification
2. `aspx-parser.ts` — ASPX page markup
3. `ascx-parser.ts` — ASCX user control markup
4. `master-parser.ts` — Master page markup
5. `ashx-parser.ts` — ASHX generic handler code
6. `webconfig-parser.ts` — Web.config XML with XDT transforms
7. `signal-tagger.ts` — shallow regex detection for non-Web-Forms frameworks

This raises the question: why not consolidate these into fewer files, or a single "Web Forms parser"?

---

## Decision

We implement 7 separate parsers, following the single-file-type pattern established by the existing 12 parsers in `packages/core/src/plugins/parsers/`.

---

## Rationale

### 1. Existing Pattern: One Parser Per File Type

The codebase already has 12 single-responsibility parsers registered in `parsers/index.ts`:

- `YAMLConfigParser`, `JSONConfigParser`, `SQLParser`, `DockerfileParser`, `TOMLConfigParser`, `EnvFileParser`, `MarkdownDocsParser`, `GraphQLSchemaParser`, `ProtobufParser`, `TerraformParser`, `MakefileParser`, `ShellScriptParser`

Each parser handles one file extension or grammar. Consolidating the .NET parsers into a single file would break this established convention without clear benefit.

### 2. Different Grammars Require Different Logic

Tasks 2.1–2.5 cover 5 distinct file formats:

| File Type | Grammar | Key Parsing Challenges |
|-----------|---------|------------------------|
| `.aspx` | HTML-like + ASP.NET directives | `<%@ Page %>`, server controls, ScriptManager, UpdatePanel |
| `.ascx` | Same as ASPX but different root | No `Page` directive, control properties exposed differently |
| `.master` | Same as ASPX but different root | `Master` directive, ContentPlaceHolders, nested master refs |
| `.ashx` | C#-like code-behind | IHttpHandler interface, WebMethod attributes, no markup |
| `Web.config` | XML with XDT semantics | connectionStrings, httpModules, membership, XDT transforms |

Mixing these into one file would create a 1000+ line parser with interleaved switch/case logic. Separate files keep each parser focused on its grammar, making the code easier to test, debug, and extend.

### 3. framework-detector Is a Meta-Parser

Task 2.0 (`framework-detector.ts`) is not a file-format parser — it's a **project classifier**. It reads:

- `.csproj` SDK attribute (`Microsoft.NET.Sdk.Web`)
- `TargetFramework` (e.g., `net48`, `net8.0`)
- File presence heuristics (`.aspx` = Web Forms, `Startup.cs` = ASP.NET Core, etc.)

This detection must **run before** the file-format parsers so they have framework context. Keeping it separate makes the dependency clear: framework-detector → aspx-parser/ascx-parser/etc.

### 4. signal-tagger Is Intentionally Shallow and Cross-Cutting

Task 2.6 (`signal-tagger.ts`) is not a full parser — it's a **lightweight regex pass** that detects patterns for frameworks we're NOT fully parsing yet:

- MVC: `[HttpGet]`, `[Route]`, `IActionResult`
- Blazor: `@page`, `@inject`, `.razor` files
- WinForms: `InitializeComponent`, `System.Windows.Forms`
- Worker: `BackgroundService`, `IHostedService`
- Minimal API: `WebApplication.CreateBuilder`, `MapGet`

Its job is to populate the new `DotNetMeta` fields (`mvcControllerName`, `blazorComponentName`, etc.) so non-Web-Forms code doesn't get silently misclassified. When MVC becomes active priority later, you **replace** the tagger's MVC detection with a full `mvc-parser.ts` — and nothing else breaks.

Keeping this shallow tagger separate from the deep Web Forms parsers makes the priority boundary explicit: Web Forms gets full structural parsing now, everything else gets signal detection until later phases.

---

## Consequences

### Positive

- **Testability:** Each parser can be unit-tested in isolation with focused fixture files.
- **Debuggability:** When extraction fails on a `.aspx` file, you know to look in `aspx-parser.ts`, not a 1500-line monolith.
- **Extensibility:** Adding MVC/Blazor parsers later means writing new files, not refactoring a giant switch statement.
- **Consistency:** Follows the established pattern in `parsers/index.ts` — no special-casing for .NET.

### Negative

- **File Count:** 7 new files instead of 1–2.
- **Registration Overhead:** Each parser must be registered in `parsers/index.ts` and wired in `extract-structure.mjs`.

The positive consequences outweigh the negatives. File count is not a complexity metric when each file has a single, clear responsibility.

---

## Alternatives Considered

### Alternative 1: One "Web Forms Parser"

Combine tasks 2.1–2.5 into `webforms-parser.ts`.

**Rejected because:**
- `.ashx` files are not "Web Forms" — they're generic handlers used across frameworks.
- `Web.config` is not Web Forms-specific — MVC, Web API, and WCF projects all use it.
- Misnames the scope: we're parsing .NET web file formats, not just Web Forms.

### Alternative 2: Group by Similarity

Combine `.aspx`/`.ascx`/`.master` (all HTML-like) into one parser, keep the rest separate.

**Rejected because:**
- The three formats have different directive sets and root elements. Sharing parsing logic would require flag parameters like `isUserControl`, `isMasterPage`, making the code harder to follow than three short files.
- The existing pattern is one parser per file extension. Breaking it for these three but not the others creates inconsistency.

---

## Related Decisions

- [DotNetMeta Field Rationale](./dotnetmeta-field-rationale.md) — explains why framework-specific data lives in `dotNetMeta` instead of new structural types.
- [ARCHITECTURE.md](../ARCHITECTURE.md) — stage boundaries ensure parsers are deterministic (no LLM) and run before graph assembly.

---

## Future Changes

When MVC becomes active priority (Phase 3 or later):

1. Write `mvc-parser.ts` with full Roslyn-based analysis (attributes, routes, filters, model binding).
2. Remove MVC detection logic from `signal-tagger.ts`.
3. Register the new parser in `parsers/index.ts`.

The existing 7 parsers remain unchanged. This incremental approach is only possible because we kept the parsers separate from the start.
