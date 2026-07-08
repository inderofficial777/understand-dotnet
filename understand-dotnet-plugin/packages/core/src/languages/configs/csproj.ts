import type { LanguageConfig } from "../types.js";

export const csprojConfig = {
  id: "csproj",
  displayName: ".NET Project File",
  extensions: [".csproj"],
  concepts: ["MSBuild", "SDK-style projects", "TargetFramework", "PackageReference", "ProjectReference", "ItemGroup"],
  filePatterns: {
    entryPoints: [],
    barrels: [],
    tests: [],
    config: ["*.csproj"],
  },
} satisfies LanguageConfig;
