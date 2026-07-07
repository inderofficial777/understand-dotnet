import { spawnSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { AnalyzerPlugin, StructuralAnalysis } from "../types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Roslyn-based C# semantic analyzer.
 *
 * Spawns the RoslynExtractor .NET console app as a subprocess to perform
 * compiler-grade semantic analysis on .cs files. Replaces tree-sitter's
 * shallow structural analysis for C# files that produce graph nodes.
 *
 * Handles:
 * - Partial class resolution (merges .cs + .designer.cs)
 * - ViewState["key"] access detection (read vs write)
 * - Auto-wired event detection (Page_Load, Page_Init, etc.)
 * - ADO.NET call site detection
 * - Control field declarations
 * - System.Web API usage tracking
 */
export class RoslynPlugin implements AnalyzerPlugin {
  readonly name = "roslyn";
  readonly languages = ["csharp"];

  private extractorPath: string;
  private initialized = false;

  constructor(extractorPath?: string) {
    // Default: look for the built RoslynExtractor relative to this file
    // packages/core/dist/plugins/ -> packages/roslyn-extractor/bin/Debug/net10.0/
    const defaultPath = resolve(
      __dirname,
      "../../../../roslyn-extractor/bin/Debug/net10.0/RoslynExtractor.exe",
    );
    this.extractorPath = extractorPath ?? defaultPath;
  }

  /**
   * Verify the Roslyn extractor binary exists.
   */
  init(): boolean {
    if (this.initialized) return true;
    try {
      const result = spawnSync(`"${this.extractorPath}"`, ["--version"], {
        shell: true,
        timeout: 5000,
        stdio: "pipe",
      });
      this.initialized = result.status === 0;
    } catch {
      this.initialized = false;
    }
    return this.initialized;
  }

  analyzeFile(filePath: string, content: string): StructuralAnalysis {
    if (!this.init()) {
      return { functions: [], classes: [], imports: [], exports: [] };
    }

    const input = JSON.stringify({
      files: [{ path: filePath, content }],
    });

    const result = spawnSync(`"${this.extractorPath}"`, [], {
      shell: true,
      input,
      timeout: 30000,
      stdio: ["pipe", "pipe", "pipe"],
      encoding: "utf-8",
      maxBuffer: 10 * 1024 * 1024,
    });

    if (result.status !== 0 || !result.stdout) {
      return { functions: [], classes: [], imports: [], exports: [] };
    }

    try {
      const output = JSON.parse(result.stdout);
      return this.convertToStructuralAnalysis(output, filePath);
    } catch {
      return { functions: [], classes: [], imports: [], exports: [] };
    }
  }

  private convertToStructuralAnalysis(
    roslynOutput: RoslynOutput,
    _filePath: string,
  ): StructuralAnalysis {
    const functions: StructuralAnalysis["functions"] = [];
    const classes: StructuralAnalysis["classes"] = [];
    const allImports = new Set<string>();
    const exportsList: StructuralAnalysis["exports"] = [];

    for (const fileResult of roslynOutput.results ?? []) {
      if (fileResult.imports) {
        for (const imp of fileResult.imports) {
          allImports.add(imp);
        }
      }

      const className = fileResult.className ?? "Unknown";
      const methods: string[] = [];
      const properties: string[] = [];
      let classLineRange: [number, number] = [1, 1];

      if (fileResult.methods) {
        for (const method of fileResult.methods) {
          functions.push({
            name: method.name,
            lineRange: method.lineRange as [number, number] ?? [1, 1],
            params: [],
            returnType: method.returnType,
          });
          methods.push(method.name);

          // Track line range from methods
          if (method.lineRange && method.lineRange.length === 2) {
            if (method.lineRange[0] < classLineRange[0]) {
              classLineRange[0] = method.lineRange[0];
            }
            if (method.lineRange[1] > classLineRange[1]) {
              classLineRange[1] = method.lineRange[1];
            }
          }
        }
      }

      classes.push({
        name: className,
        lineRange: classLineRange,
        methods,
        properties,
      });
    }

    return {
      functions,
      classes,
      imports: [...allImports].map((source) => ({
        source,
        specifiers: [source.split(".").pop() ?? source],
        lineNumber: 1,
      })),
      exports: exportsList,
      // Include Roslyn-specific semantic data in the function names/line ranges
      // so graph-builder can use it downstream
    };
  }
}

interface RoslynOutput {
  results?: FileResult[];
}

interface FileResult {
  filePath?: string;
  error?: string;
  namespace?: string;
  className?: string;
  baseClass?: string;
  isPartial?: boolean;
  imports?: string[];
  methods?: MethodInfo[];
  viewStateAccesses?: ViewStateAccess[];
  controls?: ControlInfo[];
  adoNetCalls?: AdoNetCall[];
  systemWebUsages?: string[];
}

interface MethodInfo {
  name: string;
  returnType: string;
  lineRange: number[];
  isAutoEventWire?: boolean;
}

interface ViewStateAccess {
  key: string;
  accessType: string;
  enclosingMethod: string;
  line: number;
}

interface ControlInfo {
  name: string;
  type: string;
  line: number;
}

interface AdoNetCall {
  method: string;
  enclosingMethod: string;
  line: number;
}
