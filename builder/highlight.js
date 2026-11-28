import Prism from "prismjs";
import loadLanguages from "prismjs/components/index.js";

loadLanguages(["javascript", "json", "bash", "python", "markup"]);

const LANGUAGES = {
  js: "javascript",
  json: "json",
  bash: "bash",
  py: "python",
  html: "markup",
};

export const escapeHTML = (text) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * Lines between "// highlight-start" and "// highlight-end" and the line after "// highlight-next-line"
 * are highlighted. This removes those comments and returns which lines to highlight.
 * @param {string} code
 * @returns {{code: string, highlightedLines: Set<number>}}
 */
export const removeHighlightComments = (code) => {
  const highlightedLines = new Set();
  let inHighlight = false;
  let highlightNext = false;
  const lines = [];
  for (const line of code.replace(/\n+$/, "").split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "// highlight-start") {
      inHighlight = true;
    } else if (trimmed === "// highlight-end") {
      inHighlight = false;
    } else if (trimmed === "// highlight-next-line") {
      highlightNext = true;
    } else {
      if (inHighlight || highlightNext) highlightedLines.add(lines.length);
      highlightNext = false;
      lines.push(line);
    }
  }
  return {
    code: lines.join("\n"),
    highlightedLines,
  };
};

/**
 * Prism tokens such as block comments can span multiple lines, so the spans that are
 * open at the end of a line have to be closed and then reopened on the next line.
 * @param {string} html Prism output, which only contains <span> tags and escaped text
 * @returns {string[]}
 */
const splitLines = (html) => {
  const lines = [];
  const openTags = [];
  let line = "";
  for (const [part] of html.matchAll(/<span[^>]*>|<\/span>|\n|[^<\n]+/g)) {
    if (part === "\n") {
      lines.push(line + "</span>".repeat(openTags.length));
      line = openTags.join("");
    } else {
      if (part.startsWith("<span")) openTags.push(part);
      else if (part === "</span>") openTags.pop();
      line += part;
    }
  }
  lines.push(line);
  return lines;
};

/**
 * @param {string} code Code with highlight comments already removed
 * @param {string} language Empty for plain text
 * @param {object} [options]
 * @param {Set<number>} [options.highlightedLines]
 * @param {boolean} [options.lineNumbers]
 * @param {string} [options.titleHTML]
 * @returns {string} HTML
 */
export const renderCodeBlock = (code, language, options = {}) => {
  let html;
  if (language) {
    const prismLanguage = LANGUAGES[language];
    if (!prismLanguage) {
      throw new Error(`Unknown code block language: ${language}`);
    }
    html = Prism.highlight(code, Prism.languages[prismLanguage], prismLanguage);
  } else {
    html = escapeHTML(code);
  }

  const linesHTML = splitLines(html)
    .map((line, i) => {
      const className = options.highlightedLines?.has(i) ? "line highlighted" : "line";
      return `<span class="${className}">${line}<br></span>`;
    })
    .join("");

  const title = options.titleHTML ? `<div class="code-title">${options.titleHTML}</div>` : "";
  const preClass = options.lineNumbers ? ' class="line-numbers"' : "";
  return `<div class="code-block">${title}<pre${preClass} tabindex="0"><code>${linesHTML}</code></pre></div>\n`;
};
