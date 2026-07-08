import type { LanguageConfig } from "../types.js";

export const aspxConfig = {
  id: "aspx",
  displayName: "ASP.NET Web Forms Page",
  extensions: [".aspx"],
  concepts: ["page directives", "server controls", "ViewState", "postback", "code-behind", "master pages", "ScriptManager", "UpdatePanel"],
  filePatterns: {
    entryPoints: ["Default.aspx", "index.aspx"],
    barrels: [],
    tests: [],
    config: [],
  },
} satisfies LanguageConfig;
