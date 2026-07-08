# Decision: Two-Layer .NET Schema Design

**Date:** 2026-07-08  
**Status:** Implemented  
**Context:** Phase 2 graph schema design for .NET framework support

## Decision

The knowledge graph uses a two-layer architecture to represent .NET framework concepts:

**Layer 1 — Structural (NodeType / EdgeType):**
- Generic, framework-agnostic node types: `package`, `page`, `component`, `handler`, `binding`, `query`, `entity`
- All 35 existing EdgeType values are reused
- No new structural types added for framework-specific concepts

**Layer 2 — Semantic (tags + dotNetMeta):**
- Framework identity lives in `GraphNode.tags`: `["dotnet-webforms"]`, `["dotnet-mvc"]`, `["dotnet-blazor"]`, etc.
- Concept sub-tags: `["dotnet-webforms", "master-page"]`, `["dotnet", "viewstate"]`
- Edge semantics: `GraphEdge.tags`: `["dotnet-webforms", "postback"]`
- Framework-specific data in `GraphNode.dotNetMeta`: 24 original fields + framework/MVC/Blazor/WinForms/Worker/SignalR/Minimal-API fields

## Rationale

**Problem:** Earlier attempts added .NET-specific structural types directly to the NodeType union (e.g., `"WebFormsPage"`, `"MasterPage"`, `"ViewStateBinding"`). This approach:
- Polluted the structural type system with framework-specific concepts
- Would require new structural types for every framework concept across all frameworks
- Mixed abstraction levels (generic structural vs. framework semantic)
- Made the schema rigid and hard to extend

**Solution:** The two-layer design separates structural shape from semantic meaning:

1. **Structural types describe shape:** A Web Forms page, a Razor page, and a React component all have the structural shape "page" — they render UI and have a lifecycle. The structural type captures this commonality.

2. **Tags and dotNetMeta provide semantics:** The specific framework (`dotnet-webforms` vs `dotnet-blazor`), the lifecycle details (ViewState, postback, SignalR), and the wiring (MasterPage reference, route attribute) live in tags and dotNetMeta.

3. **Extensibility:** Adding a new framework (e.g., MAUI) requires no new structural types — only new tag patterns and dotNetMeta fields.

## Examples

**Web Forms Page:**
```json
{
  "type": "page",
  "tags": ["dotnet-webforms", "master-page"],
  "dotNetMeta": {
    "framework": "webforms",
    "masterPage": "~/Site.Master",
    "viewStateEnabled": true,
    "codeBehindFile": "Default.aspx.cs"
  }
}
```

**Blazor Component:**
```json
{
  "type": "component",
  "tags": ["dotnet-blazor", "page-component"],
  "dotNetMeta": {
    "framework": "blazor",
    "componentType": "page",
    "renderMode": "server",
    "routeAttribute": "@page \"/orders/{id}\""
  }
}
```

**MVC Controller:**
```json
{
  "type": "class",
  "tags": ["dotnet-mvc", "controller"],
  "dotNetMeta": {
    "framework": "mvc",
    "controllerName": "OrdersController",
    "httpMethod": "POST",
    "routeTemplate": "api/orders/{id}"
  }
}
```

## Cross-Reference

This decision builds on the `dotNetMeta` field design documented in `docs/decisions/dotnetmeta-field-rationale.md`. The earlier decision established the field-level discipline (Identity/Relationship/Signal); this decision establishes the type-level discipline (structural vs. semantic).

## Implementation

- NodeType extended with 7 generic types: `package`, `page`, `component`, `handler`, `binding`, `query`, `entity`
- DotNetMeta interface covers all framework-specific fields
- Graph builder wires dotNetMeta from Roslyn and parser output to nodes
- Schema validation (Zod) enforces both layers
- Documented in AGENTS.md as the canonical schema reference

## Alternatives Considered

**Alternative 1: Framework-specific structural types**
- Add `WebFormsPage`, `BlazorComponent`, `MvcController`, etc. to NodeType
- Rejected: Doesn't scale, mixes abstraction levels, creates maintenance burden

**Alternative 2: Single-layer with discriminated union**
- One NodeType with framework-specific subtypes via discriminator field
- Rejected: Still requires structural types for each framework concept

**Alternative 3: Generic "framework-node" type**
- Single catch-all type with all semantics in metadata
- Rejected: Loses structural information valuable for graph analysis

The two-layer design emerged as the best balance of expressiveness, extensibility, and maintainability.
