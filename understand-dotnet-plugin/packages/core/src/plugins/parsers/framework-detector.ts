import type { AnalyzerPlugin, StructuralAnalysis } from "../../types.js";
import { XMLParser } from "fast-xml-parser";

/**
 * Detects .NET framework type and version from .csproj SDK, TargetFramework,
 * and file presence heuristics. Uses proper XML parsing instead of regex.
 *
 * Populates framework/frameworkVersion fields in DotNetMeta for downstream parsers.
 *
 * Must run BEFORE aspx-parser, ascx-parser, master-parser, etc.
 */
export class FrameworkDetector implements AnalyzerPlugin {
  name = "framework-detector";
  languages = ["csproj", "xml"];

  private xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    isArray: () => false,
  });

  analyzeFile(filePath: string, content: string): StructuralAnalysis {
    const sections: Array<{ name: string; level: number; lineRange: [number, number] }> = [];

    if (!filePath.toLowerCase().endsWith(".csproj")) {
      return { functions: [], classes: [], imports: [], exports: [], sections };
    }

    const lines = content.split("\n");
    let framework: string | undefined;
    let frameworkVersion: string | undefined;
    let sdkStyle = false;

    try {
      const doc = this.xmlParser.parse(content) as Record<string, unknown>;
      const project = doc["Project"] as Record<string, unknown> | undefined;
      if (!project) return { functions: [], classes: [], imports: [], exports: [], sections };

      // Detect SDK-style project from Project element attribute
      const sdkAttr = project["@_Sdk"] as string | undefined;
      if (sdkAttr) {
        sdkStyle = true;
        if (sdkAttr.includes("Microsoft.NET.Sdk.Web")) {
          framework = "webapi";
        } else if (sdkAttr.includes("Microsoft.NET.Sdk.Worker")) {
          framework = "worker";
        } else if (sdkAttr.includes("Microsoft.NET.Sdk.BlazorWebAssembly")) {
          framework = "blazor";
        } else if (sdkAttr.includes("Microsoft.NET.Sdk")) {
          framework = "library";
        }
      }

      // Find PropertyGroup with TargetFramework
      const propertyGroups = this.findNestedElements(project, "PropertyGroup");
      for (const pg of propertyGroups) {
        const tf = (pg as Record<string, unknown>)["TargetFramework"] as string | undefined;
        if (tf) {
          frameworkVersion = this.parseTargetFramework(tf, ref => { frameworkVersion = ref; });
          continue;
        }

        // Check for TargetFrameworkVersion (legacy)
        const tfv = (pg as Record<string, unknown>)["TargetFrameworkVersion"] as string | undefined;
        if (tfv) {
          const clean = tfv.replace(/^v/, "");
          frameworkVersion = clean.replace(".", "");
          break;
        }
      }

      // Legacy: check for System.Web references in package references
      if (!sdkStyle && !framework) {
        const itemGroups = this.findNestedElements(project, "ItemGroup");
        for (const ig of itemGroups) {
          const igObj = ig as Record<string, unknown>;
          const references = this.findNestedElements(igObj, "Reference");
          for (const ref of references) {
            const refObj = ref as Record<string, unknown>;
            const include = refObj["@_Include"] as string ?? "";
            if (include.startsWith("System.Web")) {
              framework = "webforms";
              break;
            }
          }
          if (framework) break;
        }
      }
    } catch {
      // XML parsing failed — no framework info
    }

    if (framework || frameworkVersion) {
      sections.push({
        name: `Project: ${framework || "unknown"} (${frameworkVersion || "unknown"})`,
        level: 1,
        lineRange: [1, lines.length],
      });
    }

    return {
      functions: [],
      classes: [],
      imports: [],
      exports: [],
      sections,
    };
  }

  /**
   * Parse TargetFramework string and determine framework type + version.
   * Returns the framework version string.
   */
  private parseTargetFramework(
    target: string,
    setFramework: (fw: string) => void,
  ): string {
    if (target.startsWith("net4")) {
      const version = target.replace("net", ""); // "48" from "net48"
      setFramework("webforms"); // default — refined by signal-tagger
      return version;
    }

    if (
      target.startsWith("net5") ||
      target.startsWith("net6") ||
      target.startsWith("net7") ||
      target.startsWith("net8") ||
      target.startsWith("net9") ||
      target.startsWith("net10")
    ) {
      const num = target.replace("net", "").split(".")[0];
      return `core-${num}`;
    }

    if (target.startsWith("netcoreapp")) {
      return `core-${target.replace("netcoreapp", "")}`;
    }

    if (target.startsWith("netstandard")) {
      setFramework("library");
      return target;
    }

    return target;
  }

  /**
   * Find nested elements by key in a possibly-wrapped object tree.
   * fast-xml-parser may or may not wrap single elements in arrays.
   */
  private findNestedElements(obj: Record<string, unknown>, key: string): unknown[] {
    const direct = obj[key];
    if (direct === undefined) return [];

    // If it's inside a wrapped structure (e.g., ItemGroup > { Reference: ... })
    // Walk all values to find the key
    const results: unknown[] = [];
    for (const [, value] of Object.entries(obj)) {
      if (typeof value === "object" && value !== null) {
        const inner = (value as Record<string, unknown>)[key];
        if (inner !== undefined) {
          if (Array.isArray(inner)) {
            results.push(...inner);
          } else {
            results.push(inner);
          }
        }
      }
    }

    // Also check direct
    if (Array.isArray(direct)) {
      results.push(...direct);
    } else {
      results.push(direct);
    }

    return results;
  }
}
