import type { LanguageConfig } from "../types.js";

export const masterConfig = {
  id: "master",
  displayName: "ASP.NET Web Forms Master Page",
  extensions: [".master"],
  concepts: ["master directives", "ContentPlaceHolder", "nested masters", "server controls", "code-behind"],
  filePatterns: {
    entryPoints: ["Site.Master"],
    barrels: [],
    tests: [],
    config: [],
  },
} satisfies LanguageConfig;
