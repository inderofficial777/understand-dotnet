# ADO.NET — Detection and Analysis

---

## What it is

ADO.NET is the lowest-level data access API in .NET. It provides direct connection, command, and reader classes. No ORM mapping — all data access is manual.

## Detection signals

- `System.Data.SqlClient` namespace usage
- `SqlConnection`, `SqlCommand`, `SqlDataAdapter`, `SqlDataReader` type usage
- `DataSet`, `DataTable` instantiation and population
- Connection strings read from `ConfigurationManager.ConnectionStrings`
- Inline SQL in string literals concatenated with user input

## Key patterns

### Direct connection + command

```csharp
using (var conn = new SqlConnection(connString))
using (var cmd = new SqlCommand("SELECT * FROM Orders WHERE Id = @id", conn))
{
    cmd.Parameters.AddWithValue("@id", orderId);
    conn.Open();
    using (var reader = cmd.ExecuteReader())
    {
        while (reader.Read()) { ... }
    }
}
```

### DataAdapter filling DataSet/DataTable

```csharp
var da = new SqlDataAdapter("SELECT * FROM Customers", connString);
var dt = new DataTable();
da.Fill(dt);
foreach (DataRow row in dt.Rows) { ... }
```

### Stored procedure execution

```csharp
using (var cmd = new SqlCommand("usp_GetOrdersByCustomer", conn))
{
    cmd.CommandType = CommandType.StoredProcedure;
    cmd.Parameters.AddWithValue("@CustomerId", customerId);
    using (var reader = cmd.ExecuteReader()) { ... }
}
```

## Migration concerns

- **All ADO.NET is a migration blocker** — every call site must be evaluated. Inline SQL can often be parameterized (already is in the pattern above) but may have concatenated user input that needs sanitization.
- **Async migration:** `SqlCommand` has async methods (`ExecuteReaderAsync`, `ExecuteNonQueryAsync`) starting in .NET 4.5. Scanning for sync-only usage identifies sites that need async migration.
- **Connection string management:** `ConfigurationManager.ConnectionStrings` is `System.Web`-dependent in some configurations. In .NET Core, use `IConfiguration` and `SqlConnectionFactory`.

## Graph representation

Each distinct SQL command site becomes an `AdoNetQuery` node:

| dotNetMeta field | Source |
|---|---|
| `sqlText` | The SQL string (parameterized or concatenated) |

The `USES_CONNECTION` edge links the AdoNetQuery to its `ConnectionString` config node.
