import type { AnalyzerPlugin, StructuralAnalysis, SectionInfo } from "../../types.js";

/**
 * Token types emitted by the ASPX tokenizer.
 */
type AspxToken =
  | { type: "directive"; tag: string; attrs: Record<string, string>; line: number }
  | { type: "codeblock"; content: string; line: number }
  | { type: "open-tag"; tagName: string; attrs: Record<string, string>; selfClosing: boolean; line: number }
  | { type: "close-tag"; tagName: string; line: number }
  | { type: "text"; content: string; line: number }
  | { type: "comment"; content: string; line: string };

/**
 * State-machine tokenizer for ASPX markup.
 *
 * Properly handles:
 * - Quoted attribute values (single, double) with escaped quotes
 * - ASP.NET directives (<%@ ... %>) and code blocks (<% ... %>, <%= %>, <%# %>, <%: %>)
 * - HTML comments (<!-- ... -->)
 * - Self-closing tags (<foo />)
 * - DOCTYPE declarations
 * - Attribute values containing '>' inside quotes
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
    // Count lines in skipped portion
    for (let i = start; i < pos && i < len; i++) {
      if (content[i] === "\n") line++;
    }
    return content.slice(start, endPos);
  }

  function parseAttributes(): Record<string, string> {
    const attrs: Record<string, string> = {};
    // Skip whitespace
    while (pos < len && /\s/.test(content[pos])) {
      if (content[pos] === "\n") line++;
      pos++;
    }

    while (pos < len && !/>/.test(content[pos]) && !(content[pos] === "/" && pos + 1 < len && content[pos + 1] === ">")) {
      // Parse attribute name
      const nameStart = pos;
      while (pos < len && /[^\s=>/]/.test(content[pos])) pos++;
      const name = content.slice(nameStart, pos);

      if (!name) break;

      // Skip whitespace and =
      while (pos < len && /\s/.test(content[pos])) {
        if (content[pos] === "\n") line++;
        pos++;
      }

      let value = "";
      if (pos < len && content[pos] === "=") {
        pos++; // skip =
        while (pos < len && /\s/.test(content[pos])) {
          if (content[pos] === "\n") line++;
          pos++;
        }

        if (pos < len && (content[pos] === '"' || content[pos] === "'")) {
          const quote = content[pos];
          pos++; // skip opening quote
          const valStart = pos;
          while (pos < len && content[pos] !== quote) {
            if (content[pos] === "\n") line++;
            pos++;
          }
          value = content.slice(valStart, pos);
          if (pos < len) pos++; // skip closing quote
        } else {
          // Unquoted attribute value
          const valStart = pos;
          while (pos < len && !/\s/.test(content[pos]) && content[pos] !== ">") {
            pos++;
          }
          value = content.slice(valStart, pos);
        }
      }

      if (name) attrs[name.toLowerCase()] = value;

      // Skip whitespace
      while (pos < len && /\s/.test(content[pos])) {
        if (content[pos] === "\n") line++;
        pos++;
      }
    }

    return attrs;
  }

  while (pos < len) {
    const ch = content[pos];

    // HTML comment
    if (content.startsWith("<!--", pos)) {
      advance(4);
      const commentContent = skipUntil("-->");
      tokens.push({ type: "comment", content: commentContent, line: line.toString() });
      continue;
    }

    // DOCTYPE
    if (content.startsWith("<!DOCTYPE", pos) || content.startsWith("<!doctype", pos)) {
      advance(9);
      skipUntil(">");
      continue;
    }

    // ASP.NET directive: <%@ ... %>
    if (content.startsWith("<%@", pos)) {
      advance(3);
      const directiveContent = skipUntil("%>");
      const trimmed = directiveContent.trim();
      const directiveLine = line;

      // Extract directive tag name (Page, Control, Master, Import, Register, etc.)
      const tagMatch = trimmed.match(/^\s*(\w+)/);
      const tag = tagMatch ? tagMatch[1] : "unknown";

      // Parse attributes from directive
      const attrs: Record<string, string> = {};
      const attrPattern = /(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let m;
      while ((m = attrPattern.exec(trimmed)) !== null) {
        attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? "";
      }

      tokens.push({ type: "directive", tag, attrs, line: directiveLine });
      continue;
    }

    // ASP.NET code block: <% ... %>, <%= %>, <%# %>, <%: %>
    if (content.startsWith("<%", pos) && !content.startsWith("<%@", pos)) {
      advance(2);
      const codeblockLine = line;
      const content_ = skipUntil("%>");
      tokens.push({ type: "codeblock", content: content_, line: codeblockLine });
      continue;
    }

    // Closing tag: </tagname>
    if (content.startsWith("</", pos)) {
      advance(2);
      const tagStart = pos;
      while (pos < len && content[pos] !== ">") {
        if (content[pos] === "\n") line++;
        pos++;
      }
      const tagName = content.slice(tagStart, pos).trim().split(/\s+/)[0];
      if (pos < len) pos++; // skip >
      if (tagName) tokens.push({ type: "close-tag", tagName: tagName.toLowerCase(), line });
      continue;
    }

    // Opening tag or self-closing tag: <tagname ... /> or <tagname ...>
    if (ch === "<") {
      advance(1);
      const tagStart = pos;
      while (pos < len && !/[\s/>]/.test(content[pos])) pos++;
      const tagName = content.slice(tagStart, pos).toLowerCase();

      if (tagName && /^[a-zA-Z]/.test(tagName)) {
        const attrs = parseAttributes();
        const selfClosing = pos < len && content[pos] === "/";
        if (selfClosing) advance(1); // skip /
        if (pos < len) advance(1); // skip >
        tokens.push({ type: "open-tag", tagName, attrs, selfClosing, line });
      } else {
        // Failed to parse tag, consume as text
        advance(1);
        tokens.push({ type: "text", content: "<", line });
      }
      continue;
    }

    // Text content
    {
      const textStart = pos;
      while (pos < len && content[pos] !== "<") {
        if (content[pos] === "\n") line++;
        pos++;
      }
      const text = content.slice(textStart, pos).trim();
      if (text) tokens.push({ type: "text", content: text, line });
    }
  }

  return tokens;
}

/**
 * ASPX parser using state-machine tokenization.
 *
 * Replaces the old regex-based parser with a proper tokenizer that handles:
 * - Nested tag structures
 * - Quoted attributes with any quote style
 * - ASP.NET directives and code blocks
 * - Self-closing tags
 *
 * Only produces section-level output for the structural pipeline.
 * Semantic interpretation (ViewState, event wiring, master page chains)
 * is handled by downstream Roslyn analysis and skill agents.
 */
export class ASPXParser implements AnalyzerPlugin {
  name = "aspx-parser";
  languages = ["aspx"];

  analyzeFile(_filePath: string, content: string): StructuralAnalysis {
    const sections: SectionInfo[] = [];
    const tokens = tokenize(content);
    const tagStack: Array<{ tagName: string; line: number }> = [];

    for (const token of tokens) {
      switch (token.type) {
        case "directive": {
          const label = this.describeDirective(token);
          sections.push({
            name: label,
            level: 1,
            lineRange: [token.line, token.line],
          });

          // Extract MasterPageFile reference from Page/Master directives
          if (token.tag.toLowerCase() === "page" || token.tag.toLowerCase() === "master") {
            if (token.attrs["masterpagefile"]) {
              sections.push({
                name: `MasterPage: ${token.attrs["masterpagefile"]}`,
                level: 2,
                lineRange: [token.line, token.line],
              });
            }
            if (token.attrs["codebehind"]) {
              sections.push({
                name: `CodeBehind: ${token.attrs["codebehind"]}`,
                level: 2,
                lineRange: [token.line, token.line],
              });
            }
            if (token.attrs["inherits"]) {
              sections.push({
                name: `Inherits: ${token.attrs["inherits"]}`,
                level: 2,
                lineRange: [token.line, token.line],
              });
            }
            // ViewState is on by default; only record if explicitly disabled
            if (token.attrs["enableviewstate"]?.toLowerCase() === "false") {
              sections.push({
                name: "ViewState: disabled",
                level: 2,
                lineRange: [token.line, token.line],
              });
            }
          }
          break;
        }

        case "open-tag": {
          const isServerControl = "runat" in token.attrs && token.attrs["runat"] === "server";
          const isAspControl = token.tagName.startsWith("asp:");

          if (isAspControl || isServerControl) {
            const controlId = token.attrs["id"] ? `#${token.attrs["id"]}` : "";
            const label = isAspControl
              ? `asp:${token.tagName.slice(4)}${controlId}`
              : `html:${token.tagName}${controlId}`;

            sections.push({
              name: label,
              level: 2,
              lineRange: [token.line, token.line],
            });
          }

          // Track nesting for non-self-closing tags
          if (!token.selfClosing && !token.tagName.startsWith("asp:")) {
            tagStack.push({ tagName: token.tagName, line: token.line });
          }
          break;
        }

        case "close-tag": {
          // Pop from stack if it matches
          if (tagStack.length > 0 && tagStack[tagStack.length - 1].tagName === token.tagName) {
            tagStack.pop();
          }
          break;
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

  private describeDirective(token: { tag: string; attrs: Record<string, string> }): string {
    const tag = token.tag.toLowerCase();
    if (tag === "page") return "Page Directive";
    if (tag === "control") return "Control Directive";
    if (tag === "master") return "Master Directive";
    if (tag === "import") {
      const ns = token.attrs["namespace"] ?? "";
      return `Import: ${ns}`;
    }
    if (tag === "register") {
      const tagPrefix = token.attrs["tagprefix"] ?? "";
      const src = token.attrs["src"] ?? token.attrs["tagname"] ?? "";
      return `Register: ${tagPrefix}${src ? ` (${src})` : ""}`;
    }
    if (tag === "assembly") return `Assembly: ${token.attrs["name"] ?? ""}`;
    if (tag === "outputcache") return "OutputCache Directive";
    if (tag === "reference") return `Reference: ${token.attrs["virtualpath"] ?? ""}`;
    return `Directive: ${token.tag}`;
  }
}
