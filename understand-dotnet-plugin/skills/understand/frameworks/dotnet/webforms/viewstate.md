# ViewState — Analysis and Migration Reference

---

## What it is

ViewState is a hidden form field (`__VIEWSTATE`) that carries the state of server controls across postbacks. It is serialized as base64-encoded binary data by the `LosFormatter` (legacy) or `ObjectStateFormatter`. It is the single most impactful difference between Web Forms and modern frameworks — ViewState does not exist in Blazor, MVC, or Razor Pages.

## Default state

ViewState is **on by default**. The absence of `EnableViewState="false"` in a page directive or on individual controls means ViewState is enabled. Do not treat absence as unknown — treat it as confirmed enabled per AGENTS.md.

## Access patterns in code

### Direct dictionary access

```csharp
ViewState["CustomerName"] = "Acme Corp";
string name = ViewState["CustomerName"] as string;
```

### Property-backed access (most common)

```csharp
public string CustomerName
{
    get { return ViewState["CustomerName"] as string ?? string.Empty; }
    set { ViewState["CustomerName"] = value; }
}
```

### Control-based state

```csharp
txtName.Text = "Acme Corp";  // Text property stored in ViewState
```

Control properties are automatically tracked in ViewState unless `EnableViewState="false"` is set on the control.

## Graph representation

Each ViewState access site becomes a `ViewStateBinding` node:

```json
{
  "nodeType": "ViewStateBinding",
  "id": "MyApp:Orders.OrderDetail:Page_Load:CustomerName",
  "viewStateKey": "CustomerName",
  "viewStateAccessType": "read",
  "enclosingMethod": "Page_Load",
  "confidence": 1.0
}
```

## Attack surface

ViewState MAC (Message Authentication Code) prevents tampering when configured. Without a machineKey or with a known-default machineKey, ViewState is vulnerable to:

- **ViewState injection** — attacker modifies serialized state to manipulate server-side values
- **ViewState DoS** — oversized ViewState payload causes server resource exhaustion
- **Parameter tampering** — control values stored in ViewState can be altered

### Flag conditions

- `<machineKey validationKey="AutoGenerate" />` — no protection, configures at runtime
- `<customErrors mode="Off" />` — error details may leak ViewState structure
- ViewState larger than 10KB without compression — performance and DoS concern

## Migration surface

Remove ViewState is a complete rewrite of state management. Every `ViewState["key"]` read/write must be converted to:

| ViewState use case | Blazor replacement | MVC replacement |
|---|---|---|
| Form field values | Component properties bound to inputs | Model binding to action parameters |
| UI state (expanded panels, selected tab) | Component state (`@*` directives) | Session, TempData, or client-side state |
| Temporary data between postbacks | Component parameters, cascading values | TempData, hidden fields, AJAX payload |
| Data-bound list state | `foreach` over model data | Model population in action |
| Page-level settings | Cascading parameters, DI scoped services | Action filters, view models |

## Key gotchas

- ViewState can be disabled at page level (`EnableViewState="false"` in `<%@ Page %>`), control level, or application level in `Web.config`. Check all three levels before concluding ViewState is absent.
- Some controls require ViewState. A GridView with paging or sorting cannot function without ViewState unless the data source is rebound on every postback.
- ControlState (introduced in ASP.NET 2.0) is separate from ViewState and cannot be disabled. Controls that use ControlState (GridView, DetailsView, etc.) will still function even with ViewState disabled at the page level.
- ViewState is serialized after `PreRender` completes. Any changes after this point are lost.
- The `__VIEWSTATE` field size grows linearly with the number of controls and the amount of data stored. Large ViewState (>50KB) is a common performance problem in enterprise apps.
