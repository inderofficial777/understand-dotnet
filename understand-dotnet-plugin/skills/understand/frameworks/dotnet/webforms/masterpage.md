# Master Pages — Chain Resolution and Content Mapping

---

## What they are

Master pages (`.master` files) define the shared layout for a set of content pages (`.aspx`). They use `<asp:ContentPlaceHolder>` to define regions that content pages fill with `<asp:Content>` blocks. Master pages can be nested — a child master page references a parent master page.

## Detection signals

- File extension `.master` with `<%@ Master %>` directive
- Code-behind file `.master.cs` with class inheriting `System.Web.UI.MasterPage`
- Designer file `.master.designer.cs` with ContentPlaceHolder field declarations

## Core elements

### ContentPlaceHolder (master page)

```aspx
<asp:ContentPlaceHolder ID="MainContent" runat="server">
  <!-- Default content shown if no Content block fills this region -->
  <p>Default body content</p>
</asp:ContentPlaceHolder>
```

### Content (content page)

```aspx
<asp:Content ID="Content1" ContentPlaceHolderID="MainContent" runat="server">
  <p>Custom content for this page</p>
</asp:Content>
```

### MasterPageFile directive (content page)

```aspx
<%@ Page MasterPageFile="~/Site.Master" ... %>
```

### Nested master pages

```aspx
<%@ Master MasterPageFile="~/Root.Master" ... %>
```

## Chain resolution

Master page references form a tree. The resolution algorithm:

1. Start at the content page (`.aspx`)
2. Read `MasterPageFile` attribute → load that master
3. If the master also has `MasterPageFile` → load its parent
4. Continue until `MasterPageFile` is empty or the master inherits from `System.Web.UI.MasterPage` directly
5. Validate that all `ContentPlaceHolderID` references in content pages resolve to an actual `<asp:ContentPlaceHolder>` in the chain

## Graph representation

- Each master page is a `MasterPage` node with structural type `page` and tags `["dotnet-webforms", "master"]`
- Each `USES_MASTER` edge links a content page to its immediate master
- Each `USES_MASTER_NESTED` edge (with `["dotnet-webforms", "master-page", "nested"]` tag) links a child master to its parent
- The chain is resolved transitively by following edges

## ContentPlaceHolder validation

For each content page, every `<asp:Content ContentPlaceHolderID="X">` must resolve to a `<asp:ContentPlaceHolder ID="X">` in the master page chain. Unresolved references cause a compile error in the real application but may appear in extraction output if partial analysis is done without the full chain.

## Key gotchas

- A ScriptManager on the root master page affects AJAX behavior on ALL content pages. UpdatePanels on deeply nested content pages participate in partial rendering because of the master page's ScriptManager. See `controls.md`.
- Content pages cannot add additional ContentPlaceHolders. Only master pages define them.
- Master page properties can be accessed from content pages via `Page.Master`. If the master page has a strongly-typed reference (`<%@ MasterType %>`), properties are accessible at compile time.
- Master page event handlers (`Page_Load` on the master) fire BEFORE content page handlers. The order is: master Init → content Init → master Load → content Load → content events → master PreRender → content PreRender.
- Default content inside a ContentPlaceHolder tag renders when no content page fills that region. This is common for optional regions like sidebar or footer.
