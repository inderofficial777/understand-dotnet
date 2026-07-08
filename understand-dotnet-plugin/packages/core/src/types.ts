// Node types (27 total: 5 code + 8 non-code + 3 infrastructure + 3 domain + 5 knowledge + 3 framework-generic)
export type NodeType =
  | "file" | "function" | "class" | "module" | "concept"
  | "config" | "document" | "service" | "table" | "endpoint"
  | "pipeline" | "schema" | "resource"
  | "domain" | "flow" | "step"
  | "article" | "entity" | "topic" | "claim" | "source"
  | "package" | "page" | "component" | "handler" | "binding" | "query";

// Edge types (35 total in 8 categories: Structural, Behavioral, Data flow, Dependencies, Semantic, Infrastructure/Schema, Domain, Knowledge)
export type EdgeType =
  | "imports" | "exports" | "contains" | "inherits" | "implements"  // Structural
  | "calls" | "subscribes" | "publishes" | "middleware"              // Behavioral
  | "reads_from" | "writes_to" | "transforms" | "validates"         // Data flow
  | "depends_on" | "tested_by" | "configures"                       // Dependencies
  | "related" | "similar_to"                                         // Semantic
  | "deploys" | "serves" | "provisions" | "triggers"                // Infrastructure
  | "migrates" | "documents" | "routes" | "defines_schema"          // Schema/Data
  | "contains_flow" | "flow_step" | "cross_domain"                  // Domain
  | "cites" | "contradicts" | "builds_on" | "exemplifies" | "categorized_under" | "authored_by"; // Knowledge

// Optional knowledge metadata for article/entity/topic/claim/source nodes
export interface KnowledgeMeta {
  wikilinks?: string[];
  backlinks?: string[];
  category?: string;
  content?: string;
}

// Optional .NET-specific metadata — framework identity and concept details live here.
// All fields are optional so DotNetMeta is framework-agnostic at the type level.
// New frameworks add fields here without breaking existing consumers.
export interface DotNetMeta {
  // Project identity
  namespace?: string;
  markupFile?: string;
  codeBehindFile?: string;
  designerFile?: string;

  // Web Forms
  masterPage?: string;
  viewStateEnabled?: boolean;

  // MSBuild
  sdkStyle?: boolean;
  targetFramework?: string;
  outputType?: string;

  // NuGet
  packageId?: string;
  packageVersion?: string;
  isDeprecated?: boolean;
  latestStableVersion?: string;
  targetFrameworkCompatibility?: string[];

  // Web.config
  configEnvironment?: string;
  authMode?: string;
  customErrorsMode?: string;

  // ViewState binding
  viewStateKey?: string;
  viewStateAccessType?: "read" | "write";
  enclosingMethod?: string;

  // Event wiring
  controlId?: string;
  eventName?: string;
  handlerName?: string;

  // ADO.NET / stored procedures
  sqlText?: string;

  // Framework identity — populated by framework-detector on project/module nodes
  framework?: "webforms" | "mvc" | "webapi" | "blazor" | "winforms" | "worker" | "library";
  frameworkVersion?: string; // "4.8", "core-6", "core-8", "core-9"

  // MVC / Web API — populated by signal-tagger on controller class nodes
  routeTemplate?: string;          // [Route("api/orders/{id}")]
  httpMethod?: string;             // GET, POST, PUT, DELETE
  actionName?: string;             // the method name on the controller
  controllerName?: string;         // the controller class name
  filterAttributes?: string[];     // [Authorize], [ValidateAntiForgeryToken]
  returnsType?: string;            // IActionResult, JsonResult, etc.

  // Blazor — populated by signal-tagger on component nodes
  componentType?: "page" | "layout" | "shared";
  renderMode?: "server" | "wasm" | "auto" | "static";
  routeAttribute?: string;         // @page "/orders/{id}"
  cascadingParams?: string[];      // parameters received from parent

  // WinForms — populated by signal-tagger on form nodes
  formTitle?: string;              // the window title
  isMainForm?: boolean;            // Application.Run(new MainForm())

  // Worker / hosted services — populated by signal-tagger on service nodes
  scheduleExpression?: string;     // cron or timer interval if detectable
  hostedServiceType?: "background" | "scoped" | "singleton";

  // SignalR (spans legacy and modern .NET) — populated by signal-tagger on hub nodes
  hubName?: string;
  hubMethods?: string[];

  // Minimal APIs (.NET 6+) — populated by signal-tagger on endpoint nodes
  endpointGroup?: string;          // MapGroup() prefix
  isMinimalApi?: boolean;
}

// Optional domain metadata for domain/flow/step nodes
export interface DomainMeta {
  entities?: string[];
  businessRules?: string[];
  crossDomainInteractions?: string[];
  entryPoint?: string;
  entryType?: "http" | "cli" | "event" | "cron" | "manual";
}

// GraphNode with 27 structural types + framework semantics in tags/dotNetMeta
export interface GraphNode {
  id: string;
  type: NodeType;
  name: string;
  filePath?: string;
  lineRange?: [number, number];
  summary: string;
  tags: string[];
  complexity: "simple" | "moderate" | "complex";
  languageNotes?: string;
  domainMeta?: DomainMeta;
  knowledgeMeta?: KnowledgeMeta;
  dotNetMeta?: DotNetMeta;
}

// GraphEdge with rich relationship modeling.
// tags carry framework-specific semantics (e.g. ["dotnet-webforms", "postback"])
// so EdgeType stays structural and never needs to grow for framework-specific concepts.
export interface GraphEdge {
  source: string;
  target: string;
  type: EdgeType;
  direction: "forward" | "backward" | "bidirectional";
  description?: string;
  tags: string[];
  weight: number; // 0-1
}

// Layer (logical grouping)
export interface Layer {
  id: string;
  name: string;
  description: string;
  nodeIds: string[];
}

// TourStep (for learn mode)
export interface TourStep {
  order: number;
  title: string;
  description: string;
  nodeIds: string[];
  languageLesson?: string;
}

// ProjectMeta
export interface ProjectMeta {
  name: string;
  languages: string[];
  frameworks: string[];
  description: string;
  analyzedAt: string;
  gitCommitHash: string;
}

// Root KnowledgeGraph
export interface KnowledgeGraph {
  version: string;
  kind?: "codebase" | "knowledge";
  project: ProjectMeta;
  nodes: GraphNode[];
  edges: GraphEdge[];
  layers: Layer[];
  tour: TourStep[];
}

// Theme configuration (for dashboard customization)
export interface ThemeConfig {
  presetId: string;
  accentId: string;
}

// AnalysisMeta (for persistence)
export interface AnalysisMeta {
  lastAnalyzedAt: string;
  gitCommitHash: string;
  version: string;
  analyzedFiles: number;
  theme?: ThemeConfig;
}

// Project config (for auto-update opt-in and language preference)
export interface ProjectConfig {
  autoUpdate: boolean;
  outputLanguage?: string;
}

// Non-code structural sub-interfaces
export interface SectionInfo {
  name: string;
  level: number;
  lineRange: [number, number];
}

export interface DefinitionInfo {
  name: string;
  /** Parser-reported definition kind. Known values: "table", "view", "index", "message", "enum", "type", "input", "interface", "union", "scalar", "variable", "output", "resource", "data", "section", "target", "stage" */
  kind: string;
  lineRange: [number, number];
  fields: string[];
}

export interface ServiceInfo {
  name: string;
  image?: string;
  ports: number[];
  lineRange?: [number, number];
}

export interface EndpointInfo {
  method?: string;
  path: string;
  lineRange: [number, number];
}

export interface StepInfo {
  name: string;
  lineRange: [number, number];
}

export interface ResourceInfo {
  name: string;
  kind: string;
  lineRange: [number, number];
}

export interface ReferenceResolution {
  source: string;
  target: string;
  referenceType: string; // "file", "image", "schema", "service"
  line?: number;
}

// Plugin interfaces
export interface StructuralAnalysis {
  functions: Array<{ name: string; lineRange: [number, number]; params: string[]; returnType?: string }>;
  classes: Array<{ name: string; lineRange: [number, number]; methods: string[]; properties: string[] }>;
  imports: Array<{ source: string; specifiers: string[]; lineNumber: number }>;
  exports: Array<{ name: string; lineNumber: number; isDefault?: boolean }>;
  // Non-code structural data (all optional for backward compat)
  sections?: SectionInfo[];
  definitions?: DefinitionInfo[];
  services?: ServiceInfo[];
  endpoints?: EndpointInfo[];
  steps?: StepInfo[];
  resources?: ResourceInfo[];
}

export interface ImportResolution {
  source: string;
  resolvedPath: string;
  specifiers: string[];
}

export interface CallGraphEntry {
  caller: string;
  callee: string;
  lineNumber: number;
}

export interface AnalyzerPlugin {
  name: string;
  languages: string[];
  analyzeFile(filePath: string, content: string): StructuralAnalysis;
  resolveImports?(filePath: string, content: string): ImportResolution[];
  extractCallGraph?(filePath: string, content: string): CallGraphEntry[];
  extractReferences?(filePath: string, content: string): ReferenceResolution[];
}
