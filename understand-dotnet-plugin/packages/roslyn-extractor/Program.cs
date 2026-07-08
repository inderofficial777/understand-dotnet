using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

var options = new JsonSerializerOptions
{
    PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    WriteIndented = false,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
};

var input = JsonSerializer.Deserialize<ExtractorInput>(Console.In.ReadToEnd(), options);
if (input?.Files is null || input.Files.Count == 0)
{
    Console.WriteLine(JsonSerializer.Serialize(new ExtractorOutput { Results = [] }, options));
    return;
}

var results = new List<FileResult>();
foreach (var file in input.Files)
{
    try
    {
        results.Add(AnalyzeFile(file.Path, file.Content));
    }
    catch (Exception ex)
    {
        results.Add(new FileResult
        {
            FilePath = file.Path,
            Error = ex.Message,
            Imports = [],
            Methods = [],
            ViewStateAccesses = [],
            Controls = [],
            SystemWebUsages = [],
            AdoNetCalls = [],
        });
    }
}

Console.WriteLine(JsonSerializer.Serialize(new ExtractorOutput { Results = results }, options));

static FileResult AnalyzeFile(string filePath, string content)
{
    var tree = CSharpSyntaxTree.ParseText(content, new CSharpParseOptions(LanguageVersion.Latest));
    var root = tree.GetRoot();
    var model = CSharpCompilation.Create("analysis")
        .AddSyntaxTrees(tree)
        .GetSemanticModel(tree);

    var result = new FileResult
    {
        FilePath = filePath,
        Imports = [],
        Methods = [],
        ViewStateAccesses = [],
        Controls = [],
        SystemWebUsages = [],
        AdoNetCalls = [],
        InheritanceChain = [],
        CrossFileReferences = [],
        Interfaces = [],
    };

    // Collect using directives
    var usingDirectives = root.DescendantNodes().OfType<UsingDirectiveSyntax>();
    foreach (var ud in usingDirectives)
    {
        var name = ud.Name?.ToString() ?? "";
        result.Imports.Add(name);
    }

    // Walk all types in the file
    var types = root.DescendantNodes().OfType<TypeDeclarationSyntax>();
    foreach (var typeDecl in types)
    {
        AnalyzeType(typeDecl, model, result);
    }

    return result;
}

static void AnalyzeType(TypeDeclarationSyntax typeDecl, SemanticModel model, FileResult result)
{
    var symbol = model.GetDeclaredSymbol(typeDecl);
    if (symbol is null) return;

    result.Namespace ??= symbol.ContainingNamespace?.ToString();
    result.ClassName ??= symbol.Name;
    result.IsPartial = typeDecl.Modifiers.Any(m => m.IsKind(SyntaxKind.PartialKeyword));

    // Base type and full inheritance chain
    if (symbol is INamedTypeSymbol namedSymbol)
    {
        var baseType = namedSymbol.BaseType;
        if (baseType is not null && baseType.SpecialType != SpecialType.System_Object)
        {
            result.BaseClass = baseType.ToDisplayString();

            // Build full inheritance chain
            var current = baseType;
            while (current is not null && current.SpecialType != SpecialType.System_Object)
            {
                result.InheritanceChain.Add(current.ToDisplayString());
                current = current.BaseType;
            }
        }

        // Extract implemented interfaces
        foreach (var iface in namedSymbol.Interfaces)
        {
            result.Interfaces.Add(new InterfaceImplementation
            {
                InterfaceName = iface.Name,
                FullyQualifiedName = iface.ToDisplayString(),
            });
        }
    }

    // Controls: fields with System.Web.UI.Control types (from designer.cs)
    foreach (var member in typeDecl.Members.OfType<FieldDeclarationSyntax>())
    {
        var fieldType = model.GetTypeInfo(member.Declaration.Type).Type;
        if (fieldType is not null && IsWebFormsControl(fieldType))
        {
            foreach (var variable in member.Declaration.Variables)
            {
                result.Controls.Add(new ControlInfo
                {
                    Name = variable.Identifier.ToString(),
                    Type = fieldType.ToDisplayString(),
                    Line = variable.GetLocation().GetLineSpan().StartLinePosition.Line + 1,
                });
            }
        }
    }

    // Methods
    foreach (var methodDecl in typeDecl.Members.OfType<MethodDeclarationSyntax>())
    {
        AnalyzeMethod(methodDecl, model, result);
    }

    // Properties with ViewState access
    foreach (var propDecl in typeDecl.Members.OfType<PropertyDeclarationSyntax>())
    {
        if (propDecl.AccessorList is not null)
        {
            foreach (var accessor in propDecl.AccessorList.Accessors)
            {
                if (accessor.Body is not null)
                {
                    ExtractViewStateAccesses(accessor.Body, propDecl.Identifier.ToString(), result);
                }
            }
        }
    }
}

static void AnalyzeMethod(MethodDeclarationSyntax method, SemanticModel model, FileResult result)
{
    var methodSymbol = model.GetDeclaredSymbol(method);
    var methodName = method.Identifier.ToString();
    var returnType = methodSymbol?.ReturnType?.ToDisplayString() ?? method.ReturnType?.ToString() ?? "void";

    // Detect if this is an auto-wired event (Page_Load, Page_Init, etc.)
    var isAutoEvent = methodName.StartsWith("Page_") || methodName.StartsWith("Application_") || methodName.StartsWith("Session_");

    // Extract parameters with fully resolved types (including generics)
    var parameters = new List<ParameterInfo>();
    if (methodSymbol is not null)
    {
        foreach (var param in methodSymbol.Parameters)
        {
            var paramType = param.Type.ToDisplayString();
            var isGeneric = param.Type is INamedTypeSymbol namedType && namedType.IsGenericType;

            parameters.Add(new ParameterInfo
            {
                Name = param.Name,
                Type = paramType,
                IsGeneric = isGeneric,
            });
        }
    }

    var methodInfo = new MethodInfo
    {
        Name = methodName,
        ReturnType = returnType,
        LineRange =
        [
            method.GetLocation().GetLineSpan().StartLinePosition.Line + 1,
            method.GetLocation().GetLineSpan().EndLinePosition.Line + 1,
        ],
        IsAutoEventWire = isAutoEvent,
        Parameters = parameters,
    };

    result.Methods.Add(methodInfo);

    // Extract ViewState accesses inside this method
    if (method.Body is not null)
    {
        ExtractViewStateAccesses(method.Body, methodName, result);

        // Extract ADO.NET calls
        ExtractAdoNetCalls(method.Body, methodName, result);

        // Extract cross-file references (types/methods from other files)
        ExtractCrossFileReferences(method.Body, model, result);
    }
}

static void ExtractViewStateAccesses(SyntaxNode body, string enclosingMethod, FileResult result)
{
    // Match ViewState["key"] — an element access on an identifier named "ViewState"
    var elementAccesses = body.DescendantNodes().OfType<ElementAccessExpressionSyntax>();
    foreach (var ea in elementAccesses)
    {
        if (ea.Expression is IdentifierNameSyntax idExpr && idExpr.Identifier.Text == "ViewState")
        {
            var argList = ea.ArgumentList;
            if (argList.Arguments.Count > 0)
            {
                var keyArg = argList.Arguments[0].Expression;
                var key = keyArg switch
                {
                    LiteralExpressionSyntax lit => lit.Token.ValueText,
                    _ => keyArg.ToString(),
                };

                // Determine read vs write by checking if this is on the left of an assignment
                var accessType = "read";
                if (ea.Parent is AssignmentExpressionSyntax assignment && assignment.Left == ea)
                {
                    accessType = "write";
                }

                result.ViewStateAccesses.Add(new ViewStateAccess
                {
                    Key = key,
                    AccessType = accessType,
                    EnclosingMethod = enclosingMethod,
                    Line = ea.GetLocation().GetLineSpan().StartLinePosition.Line + 1,
                });
            }
        }
    }
}

static void ExtractAdoNetCalls(SyntaxNode body, string enclosingMethod, FileResult result)
{
    // Match object creation expressions for SqlConnection, SqlCommand, SqlDataAdapter
    var objectCreations = body.DescendantNodes().OfType<ObjectCreationExpressionSyntax>();
    foreach (var oc in objectCreations)
    {
        var typeName = oc.Type.ToString();
        if (typeName is "SqlConnection" or "SqlCommand" or "SqlDataAdapter"
            or "System.Data.SqlClient.SqlConnection"
            or "System.Data.SqlClient.SqlCommand"
            or "System.Data.SqlClient.SqlDataAdapter"
            or "Microsoft.Data.SqlClient.SqlConnection"
            or "Microsoft.Data.SqlClient.SqlCommand"
            or "Microsoft.Data.SqlClient.SqlDataAdapter")
        {
            result.AdoNetCalls.Add(new AdoNetCall
            {
                Method = $"new {typeName}",
                EnclosingMethod = enclosingMethod,
                Line = oc.GetLocation().GetLineSpan().StartLinePosition.Line + 1,
            });
        }
    }

    // Match invocation expressions for ExecuteReader, ExecuteNonQuery, ExecuteScalar, Fill
    var invocations = body.DescendantNodes().OfType<InvocationExpressionSyntax>();
    foreach (var inv in invocations)
    {
        var methodName = inv.Expression switch
        {
            MemberAccessExpressionSyntax ma => ma.Name.Identifier.Text,
            _ => null,
        };

        if (methodName is "ExecuteReader" or "ExecuteNonQuery" or "ExecuteScalar" or "Fill")
        {
            result.AdoNetCalls.Add(new AdoNetCall
            {
                Method = methodName,
                EnclosingMethod = enclosingMethod,
                Line = inv.GetLocation().GetLineSpan().StartLinePosition.Line + 1,
            });
        }
    }
}

static void ExtractCrossFileReferences(SyntaxNode body, SemanticModel model, FileResult result)
{
    // Track type references that appear to be from other project files
    // (not in System namespace, not primitive types)
    var identifiers = body.DescendantNodes().OfType<IdentifierNameSyntax>();
    var seenSymbols = new HashSet<string>();

    foreach (var identifier in identifiers)
    {
        var symbolInfo = model.GetSymbolInfo(identifier);
        var symbol = symbolInfo.Symbol;

        if (symbol is null) continue;

        var symbolKey = $"{symbol.ContainingNamespace}.{symbol.Name}";
        if (seenSymbols.Contains(symbolKey)) continue;

        // Skip if it's from System namespace or a primitive
        var containingNs = symbol.ContainingNamespace?.ToDisplayString() ?? "";
        if (containingNs.StartsWith("System") || containingNs == "") continue;

        // Check if the symbol is defined in a different file
        var locations = symbol.Locations;
        if (locations.Length > 0)
        {
            var location = locations[0];
            if (location.IsInSource)
            {
                var sourceTree = location.SourceTree;
                var filePath = sourceTree?.FilePath;

                // If we can determine it's from another file, track it
                if (!string.IsNullOrEmpty(filePath) && filePath != result.FilePath)
                {
                    seenSymbols.Add(symbolKey);
                    result.CrossFileReferences.Add(new SymbolReference
                    {
                        SymbolName = symbol.Name,
                        SymbolType = symbol.Kind.ToString(),
                        DefinedAt = $"{filePath}:{location.GetLineSpan().StartLinePosition.Line + 1}",
                        Line = identifier.GetLocation().GetLineSpan().StartLinePosition.Line + 1,
                    });
                }
            }
        }
    }
}

static bool IsWebFormsControl(ITypeSymbol type)
{
    var current = type;
    while (current is not null)
    {
        var display = current.ToDisplayString();
        if (display == "System.Web.UI.Control" ||
            display == "System.Web.UI.WebControls.WebControl")
        {
            return true;
        }

        if (current is INamedTypeSymbol named)
        {
            current = named.BaseType;
        }
        else
        {
            current = null;
        }
    }
    return false;
}

// --- JSON types ---

class ExtractorInput
{
    public List<FileInput> Files { get; set; } = [];
}

class FileInput
{
    public string Path { get; set; } = "";
    public string Content { get; set; } = "";
}

class ExtractorOutput
{
    public List<FileResult> Results { get; set; } = [];
}

class FileResult
{
    public string FilePath { get; set; } = "";
    public string? Error { get; set; }
    public string? Namespace { get; set; }
    public string? ClassName { get; set; }
    public string? BaseClass { get; set; }
    public bool IsPartial { get; set; }
    public List<string> Imports { get; set; } = [];
    public List<MethodInfo> Methods { get; set; } = [];
    public List<ViewStateAccess> ViewStateAccesses { get; set; } = [];
    public List<ControlInfo> Controls { get; set; } = [];
    public List<AdoNetCall> AdoNetCalls { get; set; } = [];
    public List<string> SystemWebUsages { get; set; } = [];
    public List<string> InheritanceChain { get; set; } = [];
    public List<SymbolReference> CrossFileReferences { get; set; } = [];
    public List<InterfaceImplementation> Interfaces { get; set; } = [];
}

class MethodInfo
{
    public string Name { get; set; } = "";
    public string ReturnType { get; set; } = "";
    public int[] LineRange { get; set; } = [];
    public bool IsAutoEventWire { get; set; }
    public List<ParameterInfo> Parameters { get; set; } = [];
}

class ParameterInfo
{
    public string Name { get; set; } = "";
    public string Type { get; set; } = "";
    public bool IsGeneric { get; set; }
}

class ViewStateAccess
{
    public string Key { get; set; } = "";
    public string AccessType { get; set; } = "";
    public string EnclosingMethod { get; set; } = "";
    public int Line { get; set; }
}

class ControlInfo
{
    public string Name { get; set; } = "";
    public string Type { get; set; } = "";
    public int Line { get; set; }
}

class AdoNetCall
{
    public string Method { get; set; } = "";
    public string EnclosingMethod { get; set; } = "";
    public int Line { get; set; }
}

class SymbolReference
{
    public string SymbolName { get; set; } = "";
    public string SymbolType { get; set; } = "";
    public string? DefinedAt { get; set; }
    public int Line { get; set; }
}

class InterfaceImplementation
{
    public string InterfaceName { get; set; } = "";
    public string FullyQualifiedName { get; set; } = "";
}
