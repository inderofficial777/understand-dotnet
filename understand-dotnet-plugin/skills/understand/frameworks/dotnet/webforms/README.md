# Web Forms — Framework Reference

---

## What it is

ASP.NET Web Forms is the original web application framework for .NET (2002). Pages are composed of server-side controls that emit HTML, manage their own state via ViewState, and communicate through postbacks. It is the highest-priority analysis target for this tool because it carries the most migration complexity.

## Detection signals

A project is Web Forms when the scan manifest shows any of:

- Files with extensions: `.aspx`, `.ascx`, `.master`, `.ashx`
- Code-behind files: `.aspx.cs`, `.ascx.cs`, `.master.cs`
- Designer files: `.aspx.designer.cs`, `.ascx.designer.cs`
- `System.Web` reference in `.csproj` or `packages.config`
- `Global.asax` at project root
- `Web.config` with `<system.web>` section, `<httpModules>`, `<httpHandlers>`
- `TargetFramework` set to `net48`, `net472`, or similar legacy moniker
- Legacy `.csproj` (no `Sdk` attribute, `ToolsVersion` present)

## When to load this folder

Load `README.md` first, then branch by analysis task:

| Task | File to load |
|---|---|
| Understand page lifecycle, AutoEventWireup, postback mechanics | `lifecycle.md` |
| Identify server controls, UpdatePanel, ScriptManager behavior | `controls.md` |
| Analyze ViewState access patterns and security implications | `viewstate.md` |
| Resolve master page chains and ContentPlaceHolder relationships | `masterpage.md` |
| Parse Web.config with XDT transforms, extract auth/handler config | `webconfig.md` |

## Key constraints

- Pages are partial classes split across `.aspx.cs` (logic) and `.aspx.designer.cs` (control declarations). Both files are required for complete analysis.
- ViewState is on by default. Absence of `EnableViewState="false"` means it's enabled.
- AutoEventWireup defaults to true. `Page_Load` is wired automatically.
- Base `Web.config` is never the effective config. XDT transforms must be merged.
