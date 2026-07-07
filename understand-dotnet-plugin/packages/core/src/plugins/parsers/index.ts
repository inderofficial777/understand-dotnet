export { MarkdownParser } from "./markdown-parser.js";
export { YAMLConfigParser } from "./yaml-parser.js";
export { JSONConfigParser } from "./json-parser.js";
export { TOMLParser } from "./toml-parser.js";
export { EnvParser } from "./env-parser.js";
export { DockerfileParser } from "./dockerfile-parser.js";
export { SQLParser } from "./sql-parser.js";
export { GraphQLParser } from "./graphql-parser.js";
export { ProtobufParser } from "./protobuf-parser.js";
export { TerraformParser } from "./terraform-parser.js";
export { MakefileParser } from "./makefile-parser.js";
export { ShellParser } from "./shell-parser.js";
export { FrameworkDetector } from "./framework-detector.js";
export { ASPXParser } from "./aspx-parser.js";
export { ASCXParser } from "./ascx-parser.js";
export { MasterParser } from "./master-parser.js";
export { ASHXParser } from "./ashx-parser.js";
export { WebConfigParser } from "./webconfig-parser.js";
export { SignalTagger } from "./signal-tagger.js";

import type { PluginRegistry } from "../registry.js";
import { MarkdownParser } from "./markdown-parser.js";
import { YAMLConfigParser } from "./yaml-parser.js";
import { JSONConfigParser } from "./json-parser.js";
import { TOMLParser } from "./toml-parser.js";
import { EnvParser } from "./env-parser.js";
import { DockerfileParser } from "./dockerfile-parser.js";
import { SQLParser } from "./sql-parser.js";
import { GraphQLParser } from "./graphql-parser.js";
import { ProtobufParser } from "./protobuf-parser.js";
import { TerraformParser } from "./terraform-parser.js";
import { MakefileParser } from "./makefile-parser.js";
import { ShellParser } from "./shell-parser.js";
import { FrameworkDetector } from "./framework-detector.js";
import { ASPXParser } from "./aspx-parser.js";
import { ASCXParser } from "./ascx-parser.js";
import { MasterParser } from "./master-parser.js";
import { ASHXParser } from "./ashx-parser.js";
import { WebConfigParser } from "./webconfig-parser.js";
import { SignalTagger } from "./signal-tagger.js";

/**
 * Register all built-in non-code parsers with a PluginRegistry.
 * FrameworkDetector must run before ASPX/ASCX/Master/ASHX/WebConfig parsers.
 */
export function registerAllParsers(registry: PluginRegistry): void {
  registry.register(new MarkdownParser());
  registry.register(new YAMLConfigParser());
  registry.register(new JSONConfigParser());
  registry.register(new TOMLParser());
  registry.register(new EnvParser());
  registry.register(new DockerfileParser());
  registry.register(new SQLParser());
  registry.register(new GraphQLParser());
  registry.register(new ProtobufParser());
  registry.register(new TerraformParser());
  registry.register(new MakefileParser());
  registry.register(new ShellParser());
  registry.register(new FrameworkDetector());
  registry.register(new ASPXParser());
  registry.register(new ASCXParser());
  registry.register(new MasterParser());
  registry.register(new ASHXParser());
  registry.register(new WebConfigParser());
  registry.register(new SignalTagger());
}
