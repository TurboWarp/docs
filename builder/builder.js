import * as fs from "node:fs";
import * as fsPromises from "node:fs/promises";
import * as pathUtil from "node:path";
import { fileURLToPath } from "node:url";
import renderTemplate from "./render-template.js";
import { parseFrontMatter, renderDocs } from "./render-docs.js";

/**
 * @typedef {'development'|'production'} Mode
 */

/**
 * @typedef {Record<string, string|Buffer>} Files
 */

export const SITE_URL = "https://docs.turbowarp.org";
export const DEVELOPMENT_PORT = +process.env.PORT || 3000;

const ROOT = pathUtil.join(import.meta.dirname, "..");
const docsRoot = pathUtil.join(ROOT, "docs");
const staticRoot = pathUtil.join(ROOT, "static");
const sidebarPath = pathUtil.join(ROOT, "sidebar.json");
const redirectsPath = pathUtil.join(ROOT, "redirects.json");
const templatesRoot = pathUtil.join(import.meta.dirname, "templates");

/**
 * @returns {string} Path from `from` to `to`, using / as the separator
 */
const relativePath = (from, to) => pathUtil.relative(from, to).split(pathUtil.sep).join("/");

const listFiles = (directory) =>
  fs
    .readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relativePath(directory, pathUtil.join(entry.parentPath, entry.name)))
    .sort();

/**
 * @param {string} route eg. "/" or "/development/globals"
 * @returns {string} eg. "/index.html" or "/development/globals.html"
 */
const routeToOutputPath = (route) => (route === "/" ? "/index.html" : `${route}.html`);

/**
 * Finds a file the same way GitHub Pages does.
 * @param {Files} files
 * @param {string} path
 * @returns {{type: string, contents: string|Buffer}|null}
 */
export const getFile = (files, path) => {
  for (const candidate of [path, `${path}.html`, `${path}index.html`]) {
    if (Object.hasOwn(files, candidate)) {
      return { type: pathUtil.extname(candidate), contents: files[candidate] };
    }
  }
  return null;
};

/**
 * @param {Files} files
 * @param {string} root
 */
export const exportFiles = async (files, root) => {
  await fsPromises.rm(root, { recursive: true, force: true });
  for (const [path, contents] of Object.entries(files)) {
    const outputPath = pathUtil.join(root, path);
    await fsPromises.mkdir(pathUtil.dirname(outputPath), { recursive: true });
    await fsPromises.writeFile(outputPath, contents);
  }
};

/**
 * @param {Mode} mode
 * @returns {Files}
 */
export const build = (mode) => {
  /** @type {Files} */
  const files = {};
  const fileSources = {};
  const errors = [];
  const addFile = (path, contents, source) => {
    if (Object.hasOwn(files, path)) {
      errors.push(`${source}: ${path} is already used by ${fileSources[path]}`);
      return;
    }
    files[path] = contents;
    fileSources[path] = source;
  };

  // In development, "Try this extension" links should load the local copy.
  const origin = mode === "development" ? `http://localhost:${DEVELOPMENT_PORT}` : SITE_URL;

  for (const file of listFiles(staticRoot)) {
    addFile(`/${file}`, fs.readFileSync(pathUtil.join(staticRoot, file)), `static/${file}`);
  }

  addFile(
    "/assets/scratchblocks.js",
    fs.readFileSync(fileURLToPath(import.meta.resolve("@turbowarp/scratchblocks"))),
    "@turbowarp/scratchblocks"
  );

  const pages = listFiles(docsRoot)
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const name = `docs/${file}`;
      const sourcePath = pathUtil.join(docsRoot, file);
      const { frontMatter, markdown } = parseFrontMatter(fs.readFileSync(sourcePath, "utf-8"), name);
      const id = file.replace(/\.md$/, "");
      const route = `/${id.replace(/(^|\/)index$/, "")}`;
      return { id, name, sourcePath, route, frontMatter, markdown, links: [], headingIds: [] };
    });
  const pagesById = Object.fromEntries(pages.map((page) => [page.id, page]));
  const pagesByRoute = Object.fromEntries(pages.map((page) => [page.route, page]));
  const pagesByFile = Object.fromEntries(pages.map((page) => [page.sourcePath, page]));

  for (const page of pages) {
    const result = renderDocs(page.markdown, {
      page,
      errors,
      origin,
      links: page.links,
      headingIds: page.headingIds,
      addExampleExtension: (name, code) => addFile(`/example-extensions/${name}.js`, code, page.name),
      getRouteForFile: (file) => pagesByFile[file]?.route,
      addImage: (file) => {
        const path = `/assets/docs/${relativePath(docsRoot, file)}`;
        // Multiple pages can use the same image
        if (!Object.hasOwn(files, path)) {
          addFile(path, fs.readFileSync(file), page.name);
        }
        return path;
      },
    });
    page.html = result.html;
    page.description = result.description;
    page.title = page.frontMatter.title || result.title;
    page.sidebarLabel = page.frontMatter.sidebar_label || page.title;
    page.searchSections = result.searchSections;
    page.usesScratchblocks = result.usesScratchblocks;
  }

  // sidebar.json has page IDs and categories like {"label": "...", "link": "page ID", "items": [...]}.
  // They become {label, route?, items?} for the template.
  const sidebarPages = [];
  const resolveSidebar = (items) =>
    items.map((item) => {
      const id = typeof item === "string" ? item : item.link;
      const page = id && pagesById[id];
      if (id && !page) errors.push(`sidebar.json: unknown page ${id}`);
      if (page) sidebarPages.push(page);
      return {
        label: typeof item === "string" ? page?.sidebarLabel : item.label,
        route: page?.route,
        items: item.items && resolveSidebar(item.items),
      };
    });
  const sidebar = resolveSidebar(JSON.parse(fs.readFileSync(sidebarPath, "utf-8")));

  // Search results with the same score are shown in sidebar order, then the pages not in the sidebar.
  addFile(
    "/search-index.json",
    JSON.stringify(
      Array.from(new Set([...sidebarPages, ...pages]), (page) => ({
        title: page.title,
        route: page.route,
        sections: page.searchSections,
      }))
    ),
    "search index"
  );

  const renderShell = (data) =>
    renderTemplate("page.ejs", {
      siteURL: SITE_URL,
      description: "",
      noindex: false,
      usesScratchblocks: false,
      ...data,
    });

  const renderPage = ({ contentHTML, ...data }) =>
    renderShell({
      ...data,
      bodyHTML: renderTemplate("docs.ejs", { sidebar, route: data.route, contentHTML }),
    });

  for (const page of pages) {
    const html = renderPage({
      title: page.title,
      description: page.description,
      route: page.route,
      contentHTML: page.html,
      usesScratchblocks: page.usesScratchblocks,
    });
    addFile(routeToOutputPath(page.route), html, page.name);
  }

  const redirects = JSON.parse(fs.readFileSync(redirectsPath, "utf-8"));
  for (const [from, to] of Object.entries(redirects)) {
    if (!pagesByRoute[to]) {
      errors.push(`redirects.json: ${from} redirects to unknown page ${to}`);
    }
    addFile(routeToOutputPath(from), renderTemplate("redirect.ejs", { siteURL: SITE_URL, to }), "redirects.json");
  }

  addFile(
    "/index.html",
    renderShell({
      title: "Home",
      route: "/",
      bodyHTML: renderTemplate("home.ejs", { sidebar, route: "/" }),
    }),
    "home page"
  );

  addFile(
    "/search.html",
    renderPage({
      title: "Search",
      route: "/search",
      contentHTML: renderTemplate("search.ejs", {}),
      noindex: true,
    }),
    "search page"
  );

  addFile(
    "/404.html",
    renderPage({
      title: "Page Not Found",
      route: "/404",
      contentHTML: renderTemplate("not-found.ejs", {}),
      noindex: true,
    }),
    "404 page"
  );

  addFile(
    "/sitemap.xml",
    renderTemplate("sitemap.ejs", {
      siteURL: SITE_URL,
      routes: ["/", ...pages.map((page) => page.route)].sort(),
    }),
    "sitemap"
  );

  for (const page of pages) {
    for (const link of page.links) {
      const target = pagesByRoute[link.route];
      if (!getFile(files, link.route)) {
        errors.push(`${page.name}: broken link ${link.href}`);
      } else if (target && link.hash && !target.headingIds.includes(link.hash)) {
        errors.push(`${page.name}: link ${link.href} goes to missing heading #${link.hash}`);
      }
    }
  }

  if (errors.length) {
    throw new Error(`Build failed:\n${errors.map((error) => ` - ${error}`).join("\n")}`);
  }

  return files;
};

/**
 * Rebuilds whenever markdown files change.
 * @param {(files: Files|null) => void} callback Receives null if the build failed
 */
export const watch = (callback) => {
  const rebuild = () => {
    const start = Date.now();
    process.stdout.write(`[${new Date(start).toLocaleTimeString()}] Building... `);
    try {
      const files = build("development");
      console.log(`done in ${Date.now() - start}ms`);
      callback(files);
    } catch (error) {
      console.log("error");
      console.error(error);
      callback(null);
    }
  };

  let timeout;
  const scheduleRebuild = () => {
    clearTimeout(timeout);
    timeout = setTimeout(rebuild, 50);
  };

  for (const directory of [docsRoot, staticRoot, templatesRoot]) {
    fs.watch(directory, { recursive: true }, scheduleRebuild);
  }

  const rootFiles = [sidebarPath, redirectsPath].map((path) => pathUtil.basename(path));
  fs.watch(ROOT, (event, filename) => {
    if (rootFiles.includes(filename)) {
      scheduleRebuild();
    }
  });

  rebuild();
};
