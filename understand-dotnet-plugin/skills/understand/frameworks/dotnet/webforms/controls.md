# Web Forms Server Controls

---

## Common server controls

Server controls are declared with `runat="server"` in markup. Each becomes a field declaration in the `.designer.cs` file.

| Tag | Type | Migration target |
|---|---|---|
| `<asp:TextBox>` | Text input | `<input>` / Blazor `InputText` |
| `<asp:Button>` | Form submission button | `<button>` / Blazor `@onclick` handler |
| `<asp:LinkButton>` | Button rendered as `<a>` | Button + navigation or API call |
| `<asp:Label>` | Non-editable text display | `<span>` / Blazor output |
| `<asp:DropDownList>` | `<select>` dropdown | `<select>` / Blazor `InputSelect` |
| `<asp:ListBox>` | Multi-select list | `<select multiple>` |
| `<asp:CheckBox>` | Single checkbox | `<input type="checkbox">` |
| `<asp:CheckBoxList>` | Checkbox group | Multiple checkboxes in Blazor |
| `<asp:RadioButtonList>` | Radio button group | `<input type="radio">` group |
| `<asp:GridView>` | Table with sort, page, edit | Blazor `QuickGrid` / API + client table |
| `<asp:Repeater>` | Template-driven list | Blazor `foreach` loop |
| `<asp:DetailsView>` | Single-row detail display | Detail view component |
| `<asp:FormView>` | Template-driven single record | Detail/edit form |
| `<asp:FileUpload>` | File upload control | Blazor `InputFile` |
| `<asp:Image>` | Image display | `<img>` |
| `<asp:HyperLink>` | Navigation link | `<a>` / Blazor `NavLink` |
| `<asp:HiddenField>` | Hidden input for state | Hidden input / state management |
| `<asp:PlaceHolder>` | Container to add controls dynamically | Blazor `RenderFragment` |
| `<asp:Panel>` | Grouping container with visual style | `<div>` / Blazor component wrapper |
| `<asp:ContentPlaceHolder>` | Content region (master page only) | Blazor `@Body` / layout `@ChildContent` |
| `<asp:Content>` | Content filling a placeholder (content page) | Blazor page content |
| `<asp:Table>` | Server-side table | HTML `<table>` |

## ScriptManager and UpdatePanel

`<asp:ScriptManager>` enables client-side script services and partial-page rendering. Must be present (typically on the master page) for UpdatePanels to work.

`<asp:UpdatePanel>` defines regions that participate in partial postbacks (AJAX without full page refresh). Key attributes:

- `UpdateMode="Always"` — panel updates on every postback (default)
- `UpdateMode="Conditional"` — panel updates only when a trigger fires
- `ChildrenAsTriggers="true"` — child controls can trigger panel update (default)

Triggers (`<asp:AsyncPostBackTrigger>` / `<asp:PostBackTrigger>`) control which controls cause the panel to refresh.

**Migration note:** UpdatePanels simulate async behavior but send the full page ViewState on every partial postback. In Blazor, replace with real async components and SignalR for real-time updates. Map `ChildrenAsTriggers` to cascading parameters and event callbacks.

## ScriptManagerProxy

`<asp:ScriptManagerProxy>` is used on content pages when the ScriptManager is defined on the master page. It allows child pages to register additional scripts and services without redeclaring the ScriptManager.

## Key gotchas

- A ScriptManager on the master page owns the partial-postback graph for every child page. UpdatePanels on child pages participate automatically when `EnablePartialRendering` is true (default). You cannot evaluate AJAX behavior by looking at a single page — always check the master page.
- The designer.cs file is the definitive source for control existence. Markup can be validated against it to confirm that every `runat="server"` element has a corresponding field declaration.
- Dynamic controls added in `Page_Init` or `Page_Load` do not appear in designer.cs. They must be recreated on every postback or ViewState breaks.
- Naming containers (`INamingContainer`) affect client-side IDs. Controls inside a naming container get prefixed IDs (e.g., `ctl00_MainContent_btnSave`).
