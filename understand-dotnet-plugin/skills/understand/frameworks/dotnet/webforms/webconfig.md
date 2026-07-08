# Web.config — Effective Config and XDT Transform Merging

---

## What it is

`Web.config` is the XML configuration file for ASP.NET applications. It controls authentication, authorization, modules, handlers, connection strings, compilation settings, error handling, and more. Environment-specific transforms (`Web.Debug.config`, `Web.Release.config`, etc.) apply XDT (XML Document Transform) operations at publish time.

## Core principle

Base `Web.config` is never the effective config. `Web.Debug.config` and `Web.Release.config` use XDT transforms that add, replace, or remove elements. The effective config for any environment is the merge result. Always resolve transforms before extracting connection strings, auth config, or machineKey.

## Extraction pipeline

```
1. Read base Web.config
2. For each transform file Web.{env}.config (e.g., Web.Release.config):
   a. Apply XDT transforms in document order
   b. xdt:Transform="Replace" — replace matching element
   c. xdt:Transform="Insert" — insert after matching sibling
   d. xdt:Transform="Remove" — remove matching element
   e. xdt:Transform="SetAttributes" — set specific attributes on match
   f. xdt:Locator="Condition(@key='value')" — match condition
3. Produce effective config for each environment
4. Extract structured data from each effective config independently
```

## Key sections to extract

### connectionStrings

```xml
<connectionStrings>
  <add name="DefaultConnection" connectionString="Data Source=..." providerName="System.Data.SqlClient" />
</connectionStrings>
```

Extract: name, providerName, connectionString (sanitized — mask credentials if emitting to graph).

### system.web/authentication

```xml
<authentication mode="Forms">
  <forms name=".ASPXAUTH" loginUrl="~/Login.aspx" protection="All" timeout="30" />
</authentication>
```

Extract: mode (Windows/Forms/Passport/None), forms name, loginUrl, protection, timeout.

### system.web/machineKey

```xml
<machineKey validationKey="AutoGenerate" decryptionKey="AutoGenerate" validation="SHA1" />
```

Flag: `AutoGenerate` or default/publicly-known keys are security vulnerabilities. See AGENTS.md gotcha: "machineKey using publicly documented or default key values — this is the ViewState injection attack surface."

### system.web/httpModules and system.webServer/modules

```xml
<httpModules>
  <add name="ScriptModule" type="System.Web.Handlers.ScriptModule, System.Web.Extensions" />
</httpModules>
```

```xml
<system.webServer>
  <modules>
    <add name="ScriptModule" type="..." preCondition="managedHandler" />
  </modules>
</system.webServer>
```

Extract: name, type. IIS7+ uses `<system.webServer>`. IIS6 and earlier use `<system.web>`. Both can be present.

### system.web/httpHandlers and system.webServer/handlers

```xml
<httpHandlers>
  <add verb="*" path="*.ashx" type="MyApp.MyHandler, MyApp" />
</httpHandlers>
```

### system.web/membership, roleManager, profile

```xml
<membership>
  <providers>
    <add name="AspNetSqlMembershipProvider" type="System.Web.Security.SqlMembershipProvider" connectionStringName="DefaultConnection" />
  </providers>
</membership>
```

### system.web/customErrors

```xml
<customErrors mode="RemoteOnly" defaultRedirect="~/Error.aspx">
  <error statusCode="404" redirect="~/NotFound.aspx" />
</customErrors>
```

Flag `mode="Off"` explicitly — it's a security misconfiguration. See AGENTS.md gotcha.

### system.web/compilation

```xml
<compilation debug="true" targetFramework="4.8" />
```

### appSettings

```xml
<appSettings>
  <add key="SiteName" value="My Application" />
</appSettings>
```

## Graph representation

Each effective config (one per environment) becomes a `WebConfig` node:

| Field | Source |
|---|---|
| `configEnvironment` | The transform key (Debug, Release, Production) |
| `authMode` | `system.web/authentication/@mode` |
| `customErrorsMode` | `system.web/customErrors/@mode` |

Individual connection strings, modules, handlers, and providers become separate nodes with edges to the WebConfig node.

## Key gotchas

- Both `<system.web>` and `<system.webServer>` can define the same concept (e.g., modules). IIS 7+ uses `<system.webServer>` and ignores `<system.web>` for modules/handlers. Both must be extracted because some Azure hosting environments still read from `<system.web>`.
- `configSource` and `file` attributes on config sections point to external files. The extractor must resolve these paths and inline the content before transforming.
- `location` elements with `path` attributes apply settings to specific subdirectories or files. The effective config for a given page depends on the nearest `location` element in the hierarchy.
- Transform files can be missing. `Web.Release.config` may not exist if the project uses a CI/CD pipeline to inject config values. Missing transform files are not an error — use the base config for environments without transforms.
- `xdt:Transform="Replace"` is case-sensitive. `xdt:Transform="replace"` fails silently.
