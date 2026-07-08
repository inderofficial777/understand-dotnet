# Web Forms Page Lifecycle

---

## Stages (in order)

Every ASP.NET Web Forms page request goes through these stages:

1. **PreInit** — Master page and themes set. Cannot access ViewState or controls yet.
2. **Init** — Controls are initialized (properties set from markup/designer.cs). ViewState tracking begins after this stage.
3. **InitComplete** — Init processing done. Tracking of ViewState changes starts.
4. **PreLoad** — Load state has been applied. PreLoad logic runs before normal Load.
5. **Load** — `Page_Load` runs. This is where most application code lives. Check `IsPostBack` to distinguish initial load from postback.
6. **Control events** — Postback event handlers fire (button clicks, grid row commands, etc.). Control-specific: `Button_Click`, `GridView_RowCommand`, `DropDownList_SelectedIndexChanged`.
7. **LoadComplete** — All Load and event processing complete.
8. **PreRender** — Last chance to modify controls before rendering. ViewState is saved after this.
9. **PreRenderComplete** — PreRender done.
10. **SaveState** — ViewState is serialized and written to the page output.
11. **Render** — HTML is generated for the response.
12. **Unload** — Cleanup. Not visible to page code under normal circumstances.

## AutoEventWireup

`AutoEventWireup` defaults to `true` in the page directive. When true, the runtime automatically wires these methods:

- `Page_Init` (stage 2)
- `Page_Load` (stage 5)
- `Page_PreRender` (stage 8)
- `Page_Unload` (stage 12)

You never see `+=` event subscription for these methods in code-behind. They are wired implicitly by name convention. If you see `Page_Load` in a code-behind class and no explicit wiring, it still fires.

At migration time, `Page_Load` maps to `OnInitializedAsync` or `OnParametersSet` in Blazor, or to constructor/action-filter logic in MVC.

## PostBack

A postback is a form submission to the same page (typically via `<asp:Button runat="server">` or JavaScript `__doPostBack()`). During a postback:

- ViewState is deserialized and applied before Load
- `IsPostBack` is `true`
- Control event handlers fire after Load, before PreRender
- The same page class handles the request — no navigation to a new controller/action

Postbacks are the fundamental interaction model of Web Forms. Every postback handler is a candidate for conversion to an API endpoint + client-side interaction in a modern framework.

## Key gotchas

- `Page_Load` runs on EVERY request, including postbacks. The `if (!IsPostBack)` guard is critical.
- Control events fire AFTER `Page_Load`. If you bind data in `Page_Load` without the `IsPostBack` guard, you overwrite the postback values.
- `Page_PreRender` is the right place for last-minute data binding if you need to preserve ViewState.
- `Response.Redirect` during `Page_Load` or event handling throws `ThreadAbortException` (legacy behavior). In modern .NET, use `Response.Redirect(url, false)` and call `CompleteRequest()`.
- `Server.Transfer` short-circuits the lifecycle on the target page — it never goes through Init on the destination.
