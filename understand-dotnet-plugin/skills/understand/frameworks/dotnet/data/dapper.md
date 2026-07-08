# Dapper — Detection and Analysis

---

## What it is

Dapper is a lightweight micro-ORM by Stack Overflow. It extends `IDbConnection` with extension methods that map query results to objects. It is the most common replacement for ADO.NET manual mapping in both legacy and modern .NET projects.

## Detection signals

- Package reference: `Dapper` in `.csproj` or `packages.config`
- `Dapper.SqlMapper` type usage
- Extension method calls: `connection.Query<T>()`, `connection.QueryAsync<T>()`, `connection.Execute()`, `connection.ExecuteAsync()`
- Raw SQL string passed to Dapper extension methods
- `DynamicParameters` usage for parameterized queries

## Key patterns

### Query (return collection)

```csharp
using (var conn = new SqlConnection(connectionString))
{
    var orders = conn.Query<Order>("SELECT * FROM Orders WHERE CustomerId = @id", new { id = customerId }).ToList();
}
```

### QuerySingle (return single row)

```csharp
var order = conn.QuerySingle<Order>("SELECT * FROM Orders WHERE Id = @id", new { id = orderId });
```

### Execute (non-query command)

```csharp
conn.Execute("UPDATE Orders SET Status = @status WHERE Id = @id", new { status = "Shipped", id = orderId });
```

### Stored procedures

```csharp
var result = conn.Query<Order>("usp_GetOrders", new { CustomerId = id }, commandType: CommandType.StoredProcedure);
```

### Multi-mapping (join results)

```csharp
var sql = "SELECT * FROM Orders o INNER JOIN Customers c ON o.CustomerId = c.Id";
var orders = conn.Query<Order, Customer, Order>(sql, (order, customer) => { order.Customer = customer; return order; }).ToList();
```

## Migration concerns

- Dapper runs on .NET Core natively — it is **not** a migration blocker. The same package works on both frameworks.
- However, the SQL strings are still inline. Every Dapper call site with inline SQL is the same migration concern as ADO.NET — SQL must be validated, parameterized, and reviewed.
- Connection string management may need updating if the project uses `ConfigurationManager` (Windows/.NET Framework specific) instead of `IConfiguration`.

## Graph representation

Dapper is detected but its call sites are NOT separately represented as graph nodes. Instead, Dapper-adjacent SQL is flagged via the same `AdoNetQuery` mechanism as ADO.NET when the SQL text is extractable. The package `Dapper` in `NuGetPackage` nodes provides the signal for the agent that Dapper is in use.
