import type { LanguageConfig } from "../types.js";

export const ascxConfig = {
  id: "ascx",
  displayName: "ASP.NET Web Forms User Control",
  extensions: [".ascx"],
  concepts: ["control directives", "server controls", "properties", "events", "code-behind"],
  filePatterns: {
    entryPoints: [],
    barrels: [],
    tests: [],
    config: [],
  },
} satisfies LanguageConfig;
