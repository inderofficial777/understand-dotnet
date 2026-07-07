import type { AnalyzerPlugin, StructuralAnalysis, SectionInfo } from "../../types.js";

/**
 * Token type for MASTER markup (shared with ASPX/ASCX tokenizer logic).
 */
interface AspxToken {
  type: "directive" | "open-tag" | "close-tag" | "text" | "codeblock" | "comment";
  tagName?: string;
  tag?: string;
  attrs?: Record<string, string>;
  content?: string;
  line: number;
  selfClosing?: boolean;
}

/**
 * Minimal state-machine tokenizer for MASTER/ASPX/ASCX markup.
 */
function tokenize(content: string): AspxToken[] {
  const tokens: AspxToken[] = [];
  const len = content.length;
  let pos = 0;
  let line = 1;

  function advance(n: number): void {
    for (let i = 0; i < n && pos < len; i++) {
      if (content[pos] === "\n") line++;
      pos++;
    }
  }

  function skipUntil(end: string): string {
    const start = pos;
    const endPos = content.indexOf(end, pos);
    if (endPos === -1) {
      pos = len;
      return content.slice(start);
    }
    pos = endPos + end.length;
    for (let i = start; i < pos && i < len; i++) {
      if (content[i] === "\n") line++;
    }
    return content.slice(start, endPos);
  }

  function parseAttributes(): Record<string, string> {
    const attrs: Record<string, string> = {};
    while (pos < len && /\s/.test(content[pos])) {
      if (content[pos] === "\n") line++;
      pos++;
    }
    while (pos < len && !/>/.test(content[pos]) && !(content[pos] === "/" && pos + 1 < len && content[pos + 1] === ">")) {
      const nameStart = pos;
      while (pos < len && /[^\s=>/]/.test(content[pos])) pos++;
      const name = content.slice(nameStart, pos);
      if (!name) break;
      while (pos < len && /\s/.test(content[pos])) {
        if (content[pos] === "\n") line++;
        pos++;
      }
      let value = "";
      if (pos < len && content[pos] === "=") {
        pos++;
        while (pos < len && /\s/.test(content[pos])) {
          if (content[pos] === "\n") line++;
          pos++;
        }
        if (pos < len && (content[pos] === '"' || content[pos] === "'")) {
          const quote = content[pos];
          pos++;
          const valStart = pos;
          while (pos < len && content[pos] !== quote) {
            if (content[pos] === "\n") line++;
            pos++;
          }
          value = content.slice(valStart, pos);
          if (pos < len) pos++;
        } else {
          const valStart = pos;
          while (pos < len && !/\s/.test(content[pos]) && content[pos] !== ">") pos++;
          value = content.slice(valStart, pos);
        }
      }
      if (name) attrs[name.toLowerCase()] = value;
      while (pos < len && /\s/.test(content[pos])) {
        if (content[pos] === "\n") line++;
        pos++;
      }
    }
    return attrs;
  }

  while (pos < len) {
    if (content.startsWith("<!--", pos)) {
      advance(4);
      skipUntil("-->");
      continue;
    }
    if (content.startsWith("<!DOCTYPE", pos) || content.startsWith("<!doctype", pos)) {
      advance(9);
      skipUntil(">");
      continue;
    }
    if (content.startsWith("<%@", pos)) {
      advance(3);
      const directiveLine = line;
      const directiveContent = skipUntil("%>");
      const trimmed = directiveContent.trim();
      const tagMatch = trimmed.match(/^\s*(\w+)/);
      const tag = tagMatch ? tagMatch[1] : "unknown";
      const attrs: Record<string, string> = {};
      const attrPattern = /(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let m;
      while ((m = attrPattern.exec(trimmed)) !== null) {
        attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? "";
      }
      tokens.push({ type: "directive", tag, attrs, line: directiveLine });
      continue;
    }
    if (content.startsWith("<%", pos) && !content.startsWith("<%@", pos)) {
      advance(2);
      const codeblockLine = line;
      skipUntil("%>");
      tokens.push({ type: "codeblock", line: codeblockLine });
      continue;
    }
    if (content.startsWith("</", pos)) {
      advance(2);
      const tagStart = pos;
      while (pos < len && content[pos] !== ">") {
        if (content[pos] === "\n") line++;
        pos++;
      }
      const tagName = content.slice(tagStart, pos).trim().split(/\s+/)[0];
      if (pos < len) pos++;
      if (tagName) tokens.push({ type: "close-tag", tagName: tagName.toLowerCase(), line });
      continue;
    }
    if (content[pos] === "<") {
      advance(1);
      const tagStart = pos;
      while (pos < len && !/[\s/>]/.test(content[pos])) pos++;
      const tagName = content.slice(tagStart, pos).toLowerCase();
      if (tagName && /^[a-zA-Z]/.test(tagName)) {
        const attrs = parseAttributes();
        const selfClosing = pos < len && content[pos] === "/";
        if (selfClosing) advance(1);
        if (pos < len) advance(1);
        tokens.push({ type: "open-tag", tagName, attrs, selfClosing, line });
      } else {
        advance(1);
      }
      continue;
    }
    {
      while (pos < len && content[pos] !== "<") {
        if (content[pos] === "\n") line++;
        pos++;
      }
    }
  }
  return tokens;
}

/**
 * Master page parser using state-machine tokenization.
 *
 * Handles Master directives, ContentPlaceHolder definitions,
 * nested master page references, and server controls.
 */
export class MasterParser implements AnalyzerPlugin {
  name = "master-parser";
  languages = ["master"];

  analyzeFile(_filePath: string, content: string): StructuralAnalysis {
    const sections: SectionInfo[] = [];
    const tokens = tokenize(content);

    for (const token of tokens) {
      if (token.type === "directive" && token.tag?.toLowerCase() === "master") {
        sections.push({
          name: "Master Directive",
          level: 1,
          lineRange: [token.line, token.line],
        });

        // Nested master page reference
        if (token.attrs?.["masterpagefile"]) {
          sections.push({
            name: `Nested Master: ${token.attrs["masterpagefile"]}`,
            level: 2,
            lineRange: [token.line, token.line],
          });
        }
        if (token.attrs?.["codebehind"]) {
          sections.push({
            name: `CodeBehind: ${token.attrs["codebehind"]}`,
            level: 2,
            lineRange: [token.line, token.line],
          });
        }
      }

      if (token.type === "open-tag") {
        const isContentPlaceHolder =
          token.tagName === "asp:contentplaceholder" ||
          (token.tagName === "contentplaceholder" && token.attrs?.["runat"] === "server");

        if (isContentPlaceHolder && token.attrs?.["id"]) {
          sections.push({
            name: `ContentPlaceHolder: ${token.attrs["id"]}`,
            level: 2,
            lineRange: [token.line, token.line],
          });
        }

        // Other server controls
        const isServerControl = token.attrs?.["runat"] === "server";
        const isAspControl = token.tagName?.startsWith("asp:");

        if (isAspControl || isServerControl) {
          if (isContentPlaceHolder) continue; // already handled
          const controlId = token.attrs?.["id"] ? `#${token.attrs["id"]}` : "";
          const label = isAspControl
            ? `asp:${token.tagName!.slice(4)}${controlId}`
            : `html:${token.tagName}${controlId}`;
          sections.push({
            name: label,
            level: 2,
            lineRange: [token.line, token.line],
          });
        }
      }
    }

    return {
      functions: [],
      classes: [],
      imports: [],
      exports: [],
      sections,
    };
  }
}
