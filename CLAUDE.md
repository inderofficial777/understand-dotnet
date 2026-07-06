# Understand DotNet

A .NET-focused codebase understanding tool. Point it at any .NET repository and it
produces a structured knowledge graph, architecture documentation, and a dashboard
you can actually navigate. Built as a plugin that works in Claude Code, Cursor,
Copilot, and OpenCode — and as a CLI for pipelines that need it programmatically.

This is **not** an upgrade or migration tool. It understands codebases. A separate
tool (upgrade-assistant) consumes what this produces and does the transformation work.
Keep those concerns in separate places.

---

## What it produces

Running `/understand` on a .NET repo gives you:

- `knowledge-graph.json` — every significant piece of the codebase as nodes and edges,
  with confidence scores on anything uncertain
- `docs/` — architecture overview, module inventory, dependency analysis, all generated
  from the graph rather than from raw source
- A live dashboard you can open in the browser to explore the graph visually

The graph schema uses a two-layer design: structural node types (28 values like
`page`, `module`, `handler`) carry .NET-specific semantics through `tags` and
`dotNetMeta`. Concepts like `WebFormsPage`, `MasterPage`, `ViewStateBinding`,
`HttpModule`, and `NuGetPackage` are first-class entities in the graph — they
just use structural types + framework tags instead of polluting the type union.
Full schema is in `AGENTS.md`.

---

## How to invoke it

**As a plugin skill** — works in Claude Code, Cursor, Copilot, OpenCode:
```
/understand                    — standard run on current directory
/understand --full             — deep analysis including all config transforms
/understand --path /some/repo  — target a specific path
```

**As a CLI** — for pipelines and scripting:
```bash
npx understand-dotnet scan /path/to/repo
npx understand-dotnet scan /path/to/repo --output ./my-graph
npx understand-dotnet scan /path/to/repo --format json
```

**As a library** — for tools like upgrade-assistant that want to call it directly:
```typescript
import { scan, buildGraph } from '@understand-dotnet/core'

const manifest = await scan('/path/to/repo')
const graph    = await buildGraph(manifest)
```

The graph lands in `.Understand-DotNet/` inside the analyzed repo unless you
override the output path. The dashboard reads from there by default.

---

## Architecture

Monorepo with pnpm workspaces. Everything lives under `understand-dotnet-plugin/`.

```
understand-dotnet-plugin/
├── packages/
│   ├── core/          — analysis engine: scanner, extractor, graph builder, analyzer
│   └── dashboard/     — React dashboard (React Flow, Zustand, TailwindCSS v4)
├── src/               — skill TypeScript source
├── skills/            — skill definitions
├── agents/            — agent definitions
└── (platform configs) — .claude-plugin/, .cursor-plugin/, .copilot-plugin/, .opencode/
```

The pipeline has distinct stages that do not cross into each other's territory:

```
Scanner   → reads the file system, classifies every file, writes scan-manifest.json
Batcher   → orders the manifest for efficient processing
Extractor → runs Roslyn on .cs files, structural parsers on everything else, no LLM
GraphBuilder → assembles the knowledge graph from extractor output, no LLM
Analyzer  → LLM agents annotate the graph (complexity, risk, patterns)
DocAgent  → generates documentation from the annotated graph
```

No LLM calls happen before the Analyzer stage. The graph is built deterministically
from compiler-grade and structural data first. LLMs reason over structured facts,
not raw source code.

---

## Prerequisites

- Node.js >= 22 (developed on v24)
- pnpm >= 10 (pinned via `packageManager` in root `package.json`)
- .NET SDK (for the Roslyn extractor — called as a subprocess from the core package)

---

## Day-to-day commands

```bash
pnpm install                                      # install everything

pnpm --filter @understand-dotnet/core build       # build core
pnpm --filter @understand-dotnet/core test        # test core
pnpm --filter @understand-dotnet/skill build      # build the plugin package
pnpm --filter @understand-dotnet/dashboard build  # build dashboard
pnpm dev:dashboard                                # dashboard dev server

pnpm test                                         # all tests
pnpm lint                                         # ESLint across the project
```

---

## Conventions

- TypeScript strict mode everywhere
- Vitest for tests — skill tests live at `tests/skill/`, picked up by root `vitest.config.ts`
- ESM modules (`"type": "module"` in package.json)
- Knowledge graph output lives in `.Understand-DotNet/` in the analyzed project
- Core uses subpath exports (`./search`, `./types`, `./schema`) so the dashboard can
  import safely without pulling in Node.js modules

---

## Known sharp edges

**tree-sitter runs as WASM, not native.**
We use `web-tree-sitter` instead of native `tree-sitter` because native bindings
break on darwin/arm64 with Node 24. Don't switch this without testing on Mac.

**Dashboard imports must go through subpath exports.**
Import only from `@understand-dotnet/core/search`, `/types`, or `/schema` in
dashboard code. Never from the main entry point — it pulls in Node.js modules
that break in the browser.

**Roslyn extractor is a separate dotnet process.**
The core package spawns it as a subprocess. It needs a compatible .NET SDK on the
machine. If you see `extractor failed: command not found`, check that `dotnet` is
on the path.

**Agents omit the model field in frontmatter.**
We leave `model:` out so each platform falls back to its own configured default.
Writing `model: inherit` breaks OpenCode — it treats it as a literal model ID and
throws `ProviderModelNotFoundError`.

**Intermediate files are temporary.**
Agents write to `.Understand-DotNet/intermediate/` during a run. These get cleaned
up after graph assembly. Don't treat them as stable output.

---

## Versioning

When you push to remote, bump the version in all five of these — they must stay in sync:

- `understand-dotnet-plugin/package.json` → `"version"`
- `understand-dotnet-plugin/.claude-plugin/plugin.json` → `"version"`
- `.claude-plugin/plugin.json` → `"version"`
- `.cursor-plugin/plugin.json` → `"version"`
- `.copilot-plugin/plugin.json` → `"version"`

Note: `.claude-plugin/marketplace.json` does not carry a version. Adding fields
beyond `name` and `source` causes marketplace schema validation to fail.

---

## Testing local plugin changes

Claude Code caches plugins at `~/.claude/plugins/cache/Understand-DotNet/Understand-DotNet/<version>/`.
Symlinks don't work — Claude's file tools can't follow them. Do this instead:

```bash
# 1. Build
pnpm --filter @understand-dotnet/core build
pnpm --filter @understand-dotnet/skill build

# 2. Find the cached version
ls ~/.claude/plugins/cache/Understand-DotNet/Understand-DotNet/

# 3. Replace the cache (swap <VERSION> for what you found above)
rm -rf ~/.claude/plugins/cache/Understand-DotNet/Understand-DotNet/<VERSION>
cp -R ./understand-dotnet-plugin ~/.claude/plugins/cache/Understand-DotNet/Understand-DotNet/<VERSION>

# 4. Start a fresh Claude Code session and run /understand --full to verify
```

Re-sync after further changes:
```bash
pnpm --filter @understand-dotnet/core build && \
cp -R ./understand-dotnet-plugin/* \
  ~/.claude/plugins/cache/Understand-DotNet/Understand-DotNet/<VERSION>/
```

To go back to the published version: uninstall and reinstall from the marketplace.

---

## For agents consuming this tool from outside

If you are an agent in upgrade-assistant or another tool that wants to use
understand-dotnet's output, read `AGENTS.md` in this repo. It covers the graph
schema, what each node and edge type means, confidence scoring rules, and how to
interpret low-confidence nodes. Don't try to parse `knowledge-graph.json` without
reading that first.

---

## Going deeper

- `AGENTS.md` — graph schema, file-scope rules, parser strategy, skill authoring standards
- `ARCHITECTURE.md` — full phase map with entry/exit criteria per phase
- `references/` — fetched .NET API facts, Web Forms lifecycle notes, XDT transform rules