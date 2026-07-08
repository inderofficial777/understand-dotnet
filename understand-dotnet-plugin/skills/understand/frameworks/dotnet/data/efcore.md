# Entity Framework Core — Detection and Analysis

---

## What it is

Entity Framework Core (EF Core) is the modern cross-platform ORM for .NET (versions 6, 7, 8, 9). It is a complete rewrite from EF6 — not a port. It supports code-first workflows, migrations, and a fluent configuration API.

## Detection signals

- Package reference: `Microsoft.EntityFrameworkCore` (≥6.0) in `.csproj`
- `Microsoft.EntityFrameworkCore` namespace usage
- Class inheriting from `DbContext`
- `DbSet<TEntity>` properties on the context
- `OnModelCreating(ModelBuilder)` override with fluent API
- Migration classes in `Migrations/` folder
- `Database.EnsureCreated()` or `Database.Migrate()` calls
- `UseSqlServer`, `UseNpgsql`, `UseSqlite` etc. in `Program.cs` or `Startup.cs`

## Key patterns

### Modern DbContext

```csharp
public class OrdersContext : DbContext
{
    public DbSet<Order> Orders => Set<Order>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Order>(entity =>
        {
            entity.ToTable("Orders");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Status).HasMaxLength(50);
        });
    }
}
```

### Registration with DI

```csharp
builder.Services.AddDbContext<OrdersContext>(options =>
    options.UseSqlServer(connectionString));
```

### Raw SQL

```csharp
var orders = await context.Orders
    .FromSqlRaw("SELECT * FROM Orders WHERE Status = {0}", status)
    .ToListAsync();
```

## Migration concerns

- EF Core is the **target** for EF6 migrations. Identifying EF Core usage means the project is already modern — no EF Core migration blockers.
- However, some patterns from EF6 ported directly to EF Core produce different SQL. Query translation differences can cause runtime failures or performance regressions.
- `FromSqlRaw` and `ExecuteSqlRaw` are the EF Core equivalents of `Database.SqlQuery`. They still flag inline SQL for audit.

## Graph representation

Same as EF6 — `EntityType` nodes for entities, `AdoNetQuery` nodes for inline SQL. The tag distinguishes EF6 from EF Core: `["dotnet-ef"]` is shared, but the package version on the `NuGetPackage` node provides the EF version signal.
