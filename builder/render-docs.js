import * as fs from "node:fs";
import * as pathUtil from "node:path";
import MarkdownIt from "markdown-it";
import markdownItContainer from "markdown-it-container";
import GithubSlugger from "github-slugger";
import { escapeHTML, removeHighlightComments, renderCodeBlock } from "./highlight.js";

// From GitHub's markdown alert SVG icons: https://github.com/primer/octicons
const ICONS = {
  info: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"></path></svg>`,
  tip: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z"></path></svg>`,
  warning: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"></path></svg>`,
  danger: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"></path></svg>`,
};

// :::type -> [icon, default title]. A different title can be given with ":::type Custom title"
const ADMONITIONS = {
  note: ["info", "Note"],
  info: ["info", "Info"],
  tip: ["tip", "Tip"],
  warning: ["warning", "Warning"],
  caution: ["warning", "Caution"],
  danger: ["danger", "Danger"],
};

const md = new MarkdownIt({
  html: true,
  linkify: true,
});
// Only turn text into links if it starts with something like https://
md.linkify.set({ fuzzyLink: false });

for (const [type, [icon, defaultTitle]] of Object.entries(ADMONITIONS)) {
  md.use(markdownItContainer, type, {
    render: (tokens, idx) => {
      if (tokens[idx].nesting === 1) {
        const title = tokens[idx].info.trim().slice(type.length).trim() || defaultTitle;
        return `<div class="admonition admonition-${type}"><p class="admonition-title">${ICONS[icon]}<span>${escapeHTML(title)}</span></p>\n`;
      }
      return "</div>\n";
    },
  });
}

const getPlainText = (tokens) =>
  tokens
    .map((token) => {
      if (token.type === "text" || token.type === "code_inline") return token.content;
      if (token.type === "softbreak" || token.type === "hardbreak") return " ";
      return "";
    })
    .join("");

// Give headings the same IDs that GitHub and Docusaurus would, or a custom one with "## Heading {#custom-id}"
md.core.ruler.after("inline", "heading_ids", (state) => {
  const slugger = new GithubSlugger();
  for (let i = 0; i < state.tokens.length; i++) {
    if (state.tokens[i].type !== "heading_open") continue;
    const heading = state.tokens[i];
    const inline = state.tokens[i + 1];

    let id;
    const lastChild = inline.children.at(-1);
    const customId = lastChild?.type === "text" && lastChild.content.match(/\s*\{#([^}\s]+)\}$/);
    if (customId) {
      id = customId[1];
      lastChild.content = lastChild.content.slice(0, customId.index);
    } else {
      // h1 is slugged too even though it doesn't get an ID, so later headings match Docusaurus.
      id = slugger.slug(getPlainText(inline.children).trim());
    }

    if (heading.tag !== "h1") {
      if (state.env.headingIds.includes(id)) {
        state.env.errors.push(`${state.env.page.name}: more than one heading has the ID ${id}`);
      }
      heading.attrSet("id", id);
      state.env.headingIds.push(id);
    }
  }
});

const isExternal = (url) => /^[a-z]+:/i.test(url) || url.startsWith("//");

/**
 * Links are rewritten to absolute URLs and recorded so they can be checked after every page is rendered.
 * Links to .md files are resolved using the file system, others are resolved like a browser would.
 * markdown-it has already percent-encoded the URL.
 */
const rewriteLink = (href, env) => {
  if (isExternal(href)) {
    return href;
  }

  const [, path, query = "", hash = ""] = href.match(/^([^?#]*)(\?[^#]*)?(#.*)?$/);
  let route;
  if (path === "") {
    route = env.page.route;
  } else if (path.endsWith(".md")) {
    const file = pathUtil.resolve(pathUtil.dirname(env.page.sourcePath), decodeURIComponent(path));
    route = env.getRouteForFile(file);
    if (!route) {
      env.errors.push(`${env.page.name}: link to missing file ${href}`);
      return href;
    }
  } else {
    route = decodeURIComponent(new URL(path, `https://example.com${env.page.route}`).pathname);
  }

  env.links.push({ href, route, hash: decodeURIComponent(hash.slice(1)) });
  return encodeURI(route) + query + hash;
};

/**
 * Images are stored next to the markdown, but pages are served at a different URL, so
 * relative paths are rewritten to point to where the build puts them.
 */
const rewriteImage = (src, env) => {
  if (isExternal(src) || src.startsWith("/")) {
    return src;
  }
  const file = pathUtil.resolve(pathUtil.dirname(env.page.sourcePath), decodeURIComponent(src));
  if (!fs.existsSync(file)) {
    env.errors.push(`${env.page.name}: missing image ${src}`);
    return src;
  }
  return encodeURI(env.addImage(file));
};

md.core.ruler.push("rewrite_urls", (state) => {
  const visit = (tokens) => {
    for (const token of tokens) {
      if (token.type === "link_open") {
        token.attrSet("href", rewriteLink(token.attrGet("href"), state.env));
      } else if (token.type === "image") {
        token.attrSet("src", rewriteImage(token.attrGet("src"), state.env));
      } else if (token.type === "html_block" || token.type === "html_inline") {
        token.content = token.content.replace(
          /(<img\b[^>]*?\bsrc=")([^"]+)"/g,
          (_, before, src) => `${before}${rewriteImage(src, state.env)}"`
        );
      }
      if (token.children) {
        visit(token.children);
      }
    }
  };
  visit(state.tokens);
});

// Catch typos like ":::warn" that would otherwise be shown as text.
md.core.ruler.push("check_admonitions", (state) => {
  for (const token of state.tokens) {
    if (token.type === "inline" && /^:::/m.test(token.content)) {
      state.env.errors.push(`${state.env.page.name}: unknown or unclosed admonition: ${token.content.split("\n")[0]}`);
    }
  }
});

md.renderer.rules.heading_close = (tokens, idx) => {
  const tag = tokens[idx].tag;
  const id = tokens[idx - 2].attrGet("id");
  if (!id) {
    return `</${tag}>\n`;
  }
  return `<a class="hash-link" href="#${escapeHTML(id)}" aria-label="Link to this section">#</a></${tag}>\n`;
};

md.renderer.rules.fence = (tokens, idx, options, env) => {
  const token = tokens[idx];
  const language = token.info.trim();

  try {
    if (language === "scratch") {
      env.usesScratchblocks = true;
      // Rendered by scratchblocks in the browser because it needs a canvas to measure text
      return `<pre class="blocks">${escapeHTML(token.content)}</pre>\n`;
    }

    // eg. ```js extension=unsandboxed/turbo-mode
    const extensionMatch = language.match(/^js extension=(\S+)$/);
    if (extensionMatch) {
      const name = extensionMatch[1];
      env.addExampleExtension(name, token.content);
      // Unsandboxed extensions have to be loaded from extensions.turbowarp.org, which has its own copy.
      const extensionURL = name.startsWith("unsandboxed/")
        ? `https://extensions.turbowarp.org/docs-examples/${name}.js`
        : `${env.origin}/example-extensions/${name}.js`;
      const tryURL = `https://turbowarp.org/editor?extension=${extensionURL}`;
      const { code, highlightedLines } = removeHighlightComments(token.content);
      return renderCodeBlock(code, "js", {
        highlightedLines,
        lineNumbers: true,
        titleHTML: `${escapeHTML(name)}.js - <a href="${escapeHTML(tryURL)}" target="_blank" rel="noopener noreferrer">Try this extension</a>`,
      });
    }

    const { code, highlightedLines } = removeHighlightComments(token.content);
    return renderCodeBlock(code, language, { highlightedLines });
  } catch (e) {
    env.errors.push(`${env.page.name}: ${e.message}`);
    return "";
  }
};

/**
 * Front matter is a list of "key: value" lines between "---" lines at the start of the file.
 * @param {string} source
 * @param {string} name File name for error messages
 * @returns {{frontMatter: Record<string, string>, markdown: string}}
 */
export const parseFrontMatter = (source, name) => {
  const KEYS = ["slug", "title", "sidebar_label"];
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) {
    return { frontMatter: {}, markdown: source };
  }

  const frontMatter = {};
  for (const line of match[1].split(/\r?\n/)) {
    const [, key, value] = line.match(/^(\w+):\s*(.*)$/) || [];
    if (!KEYS.includes(key)) {
      throw new Error(`${name}: invalid front matter: ${line}`);
    }
    frontMatter[key] = value;
  }
  return { frontMatter, markdown: source.slice(match[0].length) };
};

const stripHTML = (html) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]*>/g, " ");

/**
 * Splits a page into sections at each heading for the search index. Code blocks are left out
 * because they made search results worse.
 * @param {object[]} tokens markdown-it tokens
 * @returns {{id: string, heading: string, text: string}[]} The first section is the text before any heading
 */
const getSearchSections = (tokens) => {
  const sections = [{ id: "", heading: "", text: "" }];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === "heading_open") {
      const id = token.attrGet("id");
      if (id) {
        sections.push({ id, heading: getPlainText(tokens[i + 1].children).trim(), text: "" });
      }
      i++;
    } else if (token.type === "inline") {
      sections.at(-1).text += getPlainText(token.children) + " ";
    } else if (token.type === "html_block") {
      sections.at(-1).text += stripHTML(token.content) + " ";
    }
  }
  for (const section of sections) {
    section.text = section.text.replace(/\s+/g, " ").trim();
  }
  return sections;
};

/**
 * @param {string} markdown
 * @param {object} env Information about the page and callbacks, see builder.js
 * @returns {{html: string, title: string, description: string, searchSections: object[]}}
 */
export const renderDocs = (markdown, env) => {
  const tokens = md.parse(markdown, env);
  const h1 = tokens.findIndex((t) => t.type === "heading_open" && t.tag === "h1");
  const paragraph = tokens.findIndex((t) => t.type === "paragraph_open" && t.level === 0);
  if (h1 === -1) {
    env.errors.push(`${env.page.name}: missing # title`);
  }

  return {
    html: md.renderer.render(tokens, md.options, env),
    title: h1 === -1 ? "" : getPlainText(tokens[h1 + 1].children).trim(),
    description: paragraph === -1 ? "" : getPlainText(tokens[paragraph + 1].children).trim(),
    searchSections: getSearchSections(tokens),
    usesScratchblocks: !!env.usesScratchblocks,
  };
};
