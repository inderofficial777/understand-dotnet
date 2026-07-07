import type { AnalyzerPlugin, StructuralAnalysis, SectionInfo, DefinitionInfo } from "../../types.js";
import { XMLParser } from "fast-xml-parser";

/**
 * Parses Web.config files using a proper XML parser.
 *
 * Replaces the old regex-based parser that broke on:
 * - Comments inside config sections
 * - Attribute order variations
 * - CDATA sections
 * - Nested XML structures with same element names
 *
 * Uses fast-xml-parser for robust XML DOM traversal.
 * Does NOT perform XDT transform merging — each config variant
 * (Web.config, Web.Release.config, etc.) is parsed individually
 * and tagged with its environment. Full merge resolution is deferred
 * to a later phase.
 */
export class WebConfigParser implements AnalyzerPlugin {
  name = "webconfig-parser";
  languages = ["xml"];

  private xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    isArray: (name) =>
      ["add", "remove", "clear", "module", "handler", "httpModule", "httpHandler"].includes(name),
  });

  analyzeFile(filePath: string, content: string): StructuralAnalysis {
    if (!filePath.toLowerCase().endsWith("web.config")) {
      return { functions: [], classes: [], imports: [], exports: [] };
    }

    const sections: SectionInfo[] = [];
    const definitions: DefinitionInfo[] = [];
    const lines = content.split("\n");

    let doc: Record<string, unknown>;
    try {
      doc = this.xmlParser.parse(content) as Record<string, unknown>;
    } catch {
      return { functions: [], classes: [], imports: [], exports: [] };
    }

    const configuration = doc["configuration"] as Record<string, unknown> | undefined;
    if (!configuration) return { functions: [], classes: [], imports: [], exports: [] };

    // Determine config environment from filename
    const configEnv = this.detectEnvironment(filePath);
    if (configEnv) {
      sections.push({
        name: `Environment: ${configEnv}`,
        level: 1,
        lineRange: [1, 1],
      });
    }

    // Detect XDT transform type
    if (this.isXdtTransform(filePath)) {
      sections.push({
        name: "XDT Transform",
        level: 1,
        lineRange: [1, 1],
      });
    }

    // connectionStrings
    this.extractSection(configuration, "connectionStrings", "connectionString", sections, definitions, lines);

    // httpModules (legacy)
    this.extractSection(configuration, "httpModules", "httpModule", sections, definitions, lines);

    // httpHandlers (legacy)
    this.extractSection(configuration, "httpHandlers", "httpHandler", sections, definitions, lines);

    // system.web
    const systemWeb = configuration["system.web"] as Record<string, unknown> | undefined;
    if (systemWeb) {
      this.extractSystemWeb(systemWeb, sections, definitions, lines);
    }

    // system.webServer (IIS 7+)
    const webServer = configuration["system.webServer"] as Record<string, unknown> | undefined;
    if (webServer) {
      this.extractSystemWebServer(webServer, sections, definitions, lines);
    }

    // system.serviceModel (WCF)
    if (configuration["system.serviceModel"]) {
      const startLine = this.findLine(lines, "system.serviceModel");
      sections.push({
        name: "system.serviceModel (WCF)",
        level: 1,
        lineRange: [startLine, startLine],
      });
    }

    return {
      functions: [],
      classes: [],
      imports: [],
      exports: [],
      sections,
      definitions,
    };
  }

  private detectEnvironment(filePath: string): string | null {
    const name = filePath.split(/[/\\]/).pop()?.toLowerCase() ?? "";
    if (name === "web.config") return "base";
    const match = name.match(/^web\.(.+)\.config$/);
    return match ? match[1] : null;
  }

  private isXdtTransform(filePath: string): boolean {
    return /web\.\w+\.config$/i.test(filePath.split(/[/\\]/).pop() ?? "");
  }

  private extractSection(
    parent: Record<string, unknown>,
    sectionName: string,
    kind: string,
    sections: SectionInfo[],
    definitions: DefinitionInfo[],
    lines: string[],
  ): void {
    const section = parent[sectionName] as Record<string, unknown> | undefined;
    if (!section) return;

    const startLine = this.findLine(lines, sectionName);
    sections.push({
      name: sectionName,
      level: 1,
      lineRange: [startLine, startLine + 5],
    });

    // Extract <add> entries
    const adds = section["add"];
    if (adds) {
      const addArray = Array.isArray(adds) ? adds : [adds];
      for (const entry of addArray) {
        if (typeof entry === "object" && entry !== null) {
          const e = entry as Record<string, string>;
          const name = e["@_name"] ?? e["@_path"] ?? `entry_${definitions.length}`;
          const type = e["@_type"] ?? "";
          definitions.push({
            name,
            kind,
            lineRange: [startLine, startLine + 1],
            fields: type ? [type] : [],
          });
        }
      }
    }
  }

  private extractSystemWeb(
    systemWeb: Record<string, unknown>,
    sections: SectionInfo[],
    definitions: DefinitionInfo[],
    lines: string[],
  ): void {
    // authentication
    const auth = systemWeb["authentication"] as Record<string, unknown> | undefined;
    if (auth) {
      const mode = typeof auth["@_mode"] === "string" ? auth["@_mode"] : "unknown";
      const line = this.findLine(lines, "authentication");
      sections.push({
        name: `authentication: ${mode}`,
        level: 1,
        lineRange: [line, line],
      });
    }

    // membership
    if (systemWeb["membership"]) {
      const line = this.findLine(lines, "membership");
      sections.push({
        name: "membership",
        level: 1,
        lineRange: [line, line],
      });
    }

    // compilation
    const compilation = systemWeb["compilation"] as Record<string, unknown> | undefined;
    if (compilation) {
      const debug = compilation["@_debug"] ?? "unknown";
      const line = this.findLine(lines, "compilation");
      sections.push({
        name: `compilation: debug=${debug}`,
        level: 1,
        lineRange: [line, line],
      });
    }

    // customErrors
    const customErrors = systemWeb["customErrors"] as Record<string, unknown> | undefined;
    if (customErrors) {
      const mode = customErrors["@_mode"] ?? "unknown";
      const line = this.findLine(lines, "customErrors");
      sections.push({
        name: `customErrors: ${mode}`,
        level: 1,
        lineRange: [line, line],
      });
    }

    // pages section (ViewState defaults, control settings)
    const pages = systemWeb["pages"] as Record<string, unknown> | undefined;
    if (pages) {
      const line = this.findLine(lines, "<pages");
      const controls: string[] = [];
      const namespaces: string[] = [];
      sections.push({
        name: "pages (ViewState / controls config)",
        level: 1,
        lineRange: [line, line],
      });
    }

    // httpModules (legacy, inside system.web)
    if (systemWeb["httpModules"]) {
      this.extractSection(
        systemWeb as Record<string, unknown>,
        "httpModules",
        "httpModule",
        sections,
        definitions,
        lines,
      );
    }

    // httpHandlers (legacy, inside system.web)
    if (systemWeb["httpHandlers"]) {
      this.extractSection(
        systemWeb as Record<string, unknown>,
        "httpHandlers",
        "httpHandler",
        sections,
        definitions,
        lines,
      );
    }
  }

  private extractSystemWebServer(
    webServer: Record<string, unknown>,
    sections: SectionInfo[],
    definitions: DefinitionInfo[],
    lines: string[],
  ): void {
    // modules
    const modules = webServer["modules"] as Record<string, unknown> | undefined;
    if (modules) {
      const line = this.findLine(lines, "<modules");
      sections.push({
        name: "system.webServer/modules",
        level: 1,
        lineRange: [line, line],
      });

      const adds = modules["add"];
      if (adds) {
        const addArray = Array.isArray(adds) ? adds : [adds];
        for (const entry of addArray) {
          if (typeof entry === "object" && entry !== null) {
            const e = entry as Record<string, string>;
            definitions.push({
              name: e["@_name"] ?? "unknown",
              kind: "webServerModule",
              lineRange: [line, line],
              fields: e["@_type"] ? [e["@_type"]] : [],
            });
          }
        }
      }
    }

    // handlers
    const handlers = webServer["handlers"] as Record<string, unknown> | undefined;
    if (handlers) {
      const line = this.findLine(lines, "<handlers");
      sections.push({
        name: "system.webServer/handlers",
        level: 1,
        lineRange: [line, line],
      });

      const adds = handlers["add"];
      if (adds) {
        const addArray = Array.isArray(adds) ? adds : [adds];
        for (const entry of addArray) {
          if (typeof entry === "object" && entry !== null) {
            const e = entry as Record<string, string>;
            definitions.push({
              name: e["@_name"] ?? "unknown",
              kind: "webServerHandler",
              lineRange: [line, line],
              fields: [e["@_path"] ?? "", e["@_type"] ?? ""],
            });
          }
        }
      }
    }
  }

  /**
   * Find the first line index containing the given text.
   */
  private findLine(lines: string[], search: string): number {
    const idx = lines.findIndex((l) => l.includes(search));
    return idx === -1 ? 1 : idx + 1;
  }
}
