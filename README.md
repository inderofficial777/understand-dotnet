# Understand DotNet

A .NET ecosystem understanding platform — analyze any .NET codebase with a multi-agent LLM pipeline and produce an interactive knowledge graph for exploring architecture, components, and relationships.

Built from [Understand-Anything](https://github.com/Egonex-AI/Understand-Anything), evolving toward .NET-specific analysis. See [docs/DIFFERENCES.md](./docs/DIFFERENCES.md).

---

## Quick Start

```bash
# Analyze your codebase
/understand

# Explore the dashboard
/understand-dashboard

# Ask questions about the codebase
/understand-chat How does the auth flow work?

# Analyze changes
/understand-diff

# Deep-dive into a file
/understand-explain src/Services/PaymentService.cs

# Extract business domain knowledge
/understand-domain
```

---

## Architecture

### Monorepo Structure

```
Understand-DotNet/
├── understand-dotnet-plugin/          # Plugin — all source code lives here
│   ├── packages/core/                 # Shared analysis engine (types, persistence,
│   │                                  #   tree-sitter, search, schema, tours)
│   ├── packages/dashboard/            # React + TypeScript web dashboard
│   ├── src/                           # Skill TypeScript source
│   ├── skills/                        # 7 skill definitions (understand, understand-chat,
│   │                                  #   understand-dashboard, understand-diff,
│   │                                  #   understand-explain, understand-domain,
│   │                                  #   understand-knowledge)
│   └── agents/                        # 9 agent definitions
├── docs/                              # Architecture documentation
└── scripts/                           # Utility scripts
```

### Multi-Agent Pipeline

| Phase | Agent | Role |
|-------|-------|------|
| 1 — SCAN | `project-scanner` | Discover files, detect languages/frameworks |
| 1.5 — BATCH | _(built-in)_ | Compute semantic batches |
| 2 — ANALYZE | `file-analyzer` | Extract functions, classes, imports; produce nodes/edges |
| 3 — REVIEW | `assemble-reviewer` | Review assembled graph |
| 4 — ARCHITECTURE | `architecture-analyzer` | Identify architectural layers |
| 5 — TOUR | `tour-builder` | Generate guided learning tours |
| 6 — VALIDATE | `graph-reviewer` / inline | Validate graph completeness |

File analyzers run in parallel (up to 5 concurrent, 20-30 files per batch). Supports incremental updates — only re-analyzes changed files.

### Knowledge Graph Schema

```json
{
  "version": "1.0.0",
  "project": { "name": "...", "languages": ["csharp", "html"], "frameworks": ["ASP.NET Core"], "description": "..." },
  "nodes": [{ "id": "file:path/to/file.cs", "type": "file|class|function|endpoint|...", "name": "...", "summary": "..." }],
  "edges": [{ "source": "...", "target": "...", "type": "imports|calls|inherits|...", "direction": "forward", "weight": 0.0-1.0 }],
  "layers": [{ "id": "layer:name", "name": "...", "description": "...", "nodeIds": ["..."] }],
  "tour": [{ "order": 1, "title": "...", "description": "...", "nodeIds": ["..."] }]
}
```

---

## Supported Platforms

| Platform | Setup |
|----------|-------|
| Claude Code | `/plugin install Understand-DotNet` |
| Cursor | Auto-discovery via `.cursor-plugin/` |
| VS Code + GitHub Copilot | Auto-discovery via `.copilot-plugin/` |
| OpenCode | Auto-discovery via `.opencode/` |
| Codex | Clone repo to `~/.codex/` |
| Gemini CLI | Clone repo to `~/.pi/` |

---

## Current State

This is a **bootstrap fork** of Understand-Anything with branding substitutions. The pipeline, graph schema, dashboard, and all agent definitions are inherited. Future work will add:
- Roslyn-based C# semantic analysis (replacing tree-sitter)
- .NET-specific node/edge types (namespace, assembly, NuGet, project references)
- MSBuild and solution-level dependency resolution
- .NET Framework → .NET migration assessment
