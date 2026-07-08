# .NET Data Layer Detection

---

## What this folder covers

.NET data access spans multiple technologies that cut across all application frameworks (Web Forms, MVC, Blazor, WinForms, Worker). This folder provides detection and analysis guidance for each data access pattern.

## Detection decision tree

Apply in order. The first match determines the data layer:

```
1. Is there an .edmx file in the project?
   → EF6 (Entity Framework 6 / Entity Designer)

2. Is there a .dbml file in the project?
   → LINQ-to-SQL

3. Are there class(es) inheriting from DbContext?
   → Check package references:
     ├── EntityFramework (≤6.x)      → EF6
     └── Microsoft.EntityFrameworkCore (≥6.0)  → EF Core

4. Are there class(es) with SqlCommand, SqlDataAdapter, DataSet, DataTable usage?
   → ADO.NET

5. Are there class(es) using Dapper.SqlMapper or Query/QueryAsync extensions?
   → Dapper

6. Multiple technologies detected?
   → Mark all that apply. Hybrid data layers are common in legacy .NET.
```

## When to load each file

| Detection result | Read |
|---|---|
| ADO.NET | `adonet.md` |
| EF6 (.edmx or DbContext + EntityFramework package) | `ef6.md` |
| EF Core (Microsoft.EntityFrameworkCore package) | `efcore.md` |
| LINQ-to-SQL (.dbml or DataContext inheritance) | `linq-to-sql.md` |
| Dapper | `dapper.md` |
| Multiple | All matching files |

## Edge cases

- **Mixed data layers:** A single project can use ADO.NET for some queries and EF6 for others. Split extraction by type usage — flag each call site independently.
- **Dapper on top of EF:** Some projects use EF for schema management and Dapper for read-heavy queries. Both are active — treat as hybrid.
- **No data layer detected:** The project may use a third-party ORM (NHibernate, ServiceStack.OrmLite, etc.) or file-based storage. Flag as `UNKNOWN_DATA_LAYER` in the graph.
