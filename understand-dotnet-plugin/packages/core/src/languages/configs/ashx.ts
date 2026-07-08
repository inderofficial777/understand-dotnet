import type { LanguageConfig } from "../types.js";

export const ashxConfig = {
  id: "ashx",
  displayName: "ASP.NET Generic Handler",
  extensions: [".ashx"],
  concepts: ["IHttpHandler", "ProcessRequest", "WebMethod", "AJAX handlers", "HTTP requests"],
  filePatterns: {
    entryPoints: [],
    barrels: [],
    tests: [],
    config: [],
  },
} satisfies LanguageConfig;
