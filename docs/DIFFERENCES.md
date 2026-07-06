# Understand DotNet — Differences from Understand-Anything

> **Status:** Bootstrap fork with structural cleanup. Pipeline, dashboard, and agent logic are inherited unchanged.

## Identity Changes (Branding)

| Aspect | Understand-Anything | Understand-DotNet |
|--------|-------------------|-------------------|
| Package scope | `@understand-anything/*` | `@understand-dotnet/*` |
| Plugin directory | `understand-anything-plugin/` | `understand-dotnet-plugin/` |
| Runtime directory | `.understand-anything/` | `.Understand-DotNet/` |
| Plugin config | `.claude-plugin/`, `.cursor-plugin/`, `.copilot-plugin/` | Same + `.opencode/` |

## Structural Changes

| Item | Removed | Reason |
|------|---------|--------|
| `homepage/` | ✅ | Site-specific, not part of plugin |
| `assets/` | ✅ | README images, not needed for plugin |
| `.github/` | ✅ | CI/workflows for upstream repo |
| `tests/` (root) | ✅ | Plugin tests live inside plugin |
| `READMEs/` | ✅ | Multi-language translations |
| `CODE_OF_CONDUCT.md` | ✅ | Repo governance, not plugin |
| `CONTRIBUTING.md` | ✅ | Repo governance, not plugin |
| `SECURITY.md` | ✅ | Repo governance, not plugin |
| `install.ps1` / `install.sh` | ✅ | End-user installers, not for plugin dev |
| `LICENSE` | ✅ | Legal file, not used by modules |
| `skills/understand-onboard/` | ✅ | Replaced by `/understand-explain` |

## What Is Kept Unchanged

- ✅ Multi-agent orchestration pipeline (Phases 0–7, 9 agents)
- ✅ Batch processing logic and merge scripts
- ✅ LLM prompts and agent instructions
- ✅ Knowledge graph schema (node types, edge types, layers, tour)
- ✅ All language configs and parsers (including C# tree-sitter)
- ✅ Dashboard UI and visualization
- ✅ Incremental analysis and fingerprinting
- ✅ Core analysis engine (`packages/core/`)
- ✅ All remaining skill definitions (7 skills)
- ✅ Build system, TypeScript config, ESLint, Vitest

## What Was Added

| Item | Description |
|------|-------------|
| `.opencode/opencode.json` | OpenCode plugin registration with all 7 skills and 9 agents |

## Planned .NET Enhancements

- [ ] **Roslyn integration** — Replace tree-sitter C# analysis with Roslyn semantic model
- [ ] **.NET graph schema** — Namespace, assembly, NuGet, DI, async flow nodes/edges
- [ ] **Web Forms analysis** — .aspx, .ascx, code-behind, legacy detection
- [ ] **MSBuild/NuGet analysis** — Project references, package graph, TFM resolution
- [ ] **Migration assessment** — .NET Framework → .NET compatibility reports
- [ ] **Enhanced dashboard** — .NET-specific visualizations, migration heatmap
- [ ] **Legacy pattern detection** — Migration blockers, obsolete API usage
- [ ] **Multi-project solution analysis** — Cross-project dependency graph
