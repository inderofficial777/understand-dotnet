# Legacy C# Idioms — .NET Framework Pattern Supplement

Supplements `skills/understand/languages/csharp.md` (generic C# reference). This file covers legacy/.NET-specific idioms only — do not duplicate generic language features here. Load when `framework` metadata resolves to a .NET project.

---

## Detection signals — legacy C# patterns

### HttpContext.Current static access

```csharp
HttpContext.Current.Items["user"] = user;
HttpContext.Current.Session["cart"] = cart;
HttpContext.Current.Response.Redirect("~/Login.aspx");
```

Signal: threaded static accessor tied to ASP.NET pipeline. Does not exist in .NET Core — replaced by `IHttpContextAccessor` via DI. Every call site is a migration blocker.

### Code-behind partial classes

```csharp
public partial class OrderDetail : System.Web.UI.Page
{
    protected void Page_Load(object sender, EventArgs e) { }
}
```

Signal: `partial` keyword on a class inheriting `System.Web.UI.Page`. The counterpart lives in `.aspx.designer.cs` with control field declarations. Never analyze one without the other — AGENTS.md: "You never read a `.aspx.cs` file without also reading its `.aspx.designer.cs`."

### DataSet / DataTable patterns

```csharp
DataSet ds = new DataSet();
SqlDataAdapter da = new SqlDataAdapter(query, connString);
da.Fill(ds, "Orders");
DataTable dt = ds.Tables["Orders"];
foreach (DataRow row in dt.Rows) { ... }
```

Signal: disconnected in-memory data access. No ORM mapping. All column access is string-keyed. Migration path: replace with DataReader or ORM.

### SqlDataReader forward-only access

```csharp
using (SqlCommand cmd = new SqlCommand(sql, conn))
using (SqlDataReader reader = cmd.ExecuteReader())
{
    while (reader.Read())
    {
        int id = (int)reader["Id"];
        string name = reader["Name"].ToString();
    }
}
```

Signal: low-level ADO.NET. Reader must stay open during iteration. Cannot pass across async boundaries without `MultipleActiveResultSets`. Every call site needs evaluation for async migration.

### APM (BeginInvoke / EndInvoke) async pattern

```csharp
IAsyncResult result = BeginInvoke(SomeMethod, null, null);
// ... other work ...
EndInvoke(result);
```

Also includes Event-based Async Pattern (EAP):
```csharp
backgroundWorker.DoWork += (s, e) => { ... };
backgroundWorker.RunWorkerAsync();
```

Signal: pre-Task async. Both APM and EAP predate `Task`/`async`/`await`. Every call site is a migration target for `Task.Run` / `Task.Factory.StartNew`.

### Server.Transfer vs Response.Redirect

```csharp
Server.Transfer("~/Error.aspx");   // server-side transfer, URL stays the same
Response.Redirect("~/Login.aspx"); // client-side redirect, URL changes
```

`Server.Transfer` preserves `HttpContext` and `Page` state — but breaks postback, ViewState, and URL semantics. `Response.Redirect` is the safer migration target but loses server-side state.

### ViewState-adjacent field patterns

```csharp
public string CustomerName
{
    get { return ViewState["CustomerName"] as string ?? string.Empty; }
    set { ViewState["CustomerName"] = value; }
}
```

Signal: property backed by ViewState rather than a private field. Distinct from auto-properties or field-backed properties in modern C#. Every property following `ViewState["key"]` get/set pattern is a `ViewStateBinding` candidate.

### IsPostBack guard

```csharp
protected void Page_Load(object sender, EventArgs e)
{
    if (!IsPostBack)
    {
        // Initial load: bind dropdowns, build grids
        BindCategories();
        LoadOrders();
    }
    // Runs on every request, including postbacks
    BindValidation();
}
```

Signal: `IsPostBack` property on `Page`. Determines whether the page load is initial (GET) or a postback (POST). Code inside `if (!IsPostBack)` runs only once per page lifetime. Migration must account for the request-type distinction — Blazor and MVC don't have this concept.

### Application / Session / Cache state

```csharp
Application["TotalVisits"] = (int)Application["TotalVisits"] + 1;
Session["UserId"] = userId;
Cache.Insert("ProductList", products, null, DateTime.Now.AddMinutes(10), Cache.NoSlidingExpiration);
```

Signal: global mutable state in ASP.NET application. `Application` is process-wide, `Session` is per-user, `Cache` is shared and evictable. None have direct equivalents in .NET Core — replaced by `IDistributedCache`, `IMemoryCache`, and state management services. Every call site is a migration concern.
