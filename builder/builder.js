import * as fs from "node:fs";
import * as fsPromises from "node:fs/promises";
import * as pathUtil from "node:path";
import { fileURLToPath } from "node:url";
import chokidar from "chokidar";
import renderTemplate from "./render-template.js";
import { parseFrontMatter, renderDocs } from "./render-docs.js";

/**
 * @typedef {'development'|'production'} Mode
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
 * @param {string} directory
 * @returns {string[]} Paths relative to directory, using / as the separator
 */
const listFiles = (directory) =>
  fs
    .readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => pathUtil.relative(directory, pathUtil.join(entry.parentPath, entry.name)).split(pathUtil.sep).join("/"))
    .sort();

/**
 * @param {string} route eg. "/" or "/development/globals"
 * @returns {string} eg. "/index.html" or "/development/globals.html"
 */
const routeToOutputPath = (route) => (route === "/" ? "/index.html" : `${route}.html`);

class Build {
  constructor() {
    /** @type {Record<string, string|Buffer>} Maps paths like "/cors.html" to their contents */
    this.files = {};
  }

  /**
   * Finds a file the same way GitHub Pages does.
   * @param {string} path
   * @returns {{type: string, contents: string|Buffer}|null}
   */
  getFile(path) {
    for (const candidate of [path, `${path}.html`, `${path}index.html`]) {
      if (Object.hasOwn(this.files, candidate)) {
        return {
          type: pathUtil.extname(candidate),
          contents: this.files[candidate],
        };
      }
    }
    return null;
  }

  /**
   * @param {string} root
   */
  async export(root) {
    await fsPromises.rm(root, { recursive: true, force: true });
    for (const [path, contents] of Object.entries(this.files)) {
      const outputPath = pathUtil.join(root, path);
      await fsPromises.mkdir(pathUtil.dirname(outputPath), { recursive: true });
      await fsPromises.writeFile(outputPath, contents);
    }
  }
}

class Builder {
  /**
   * @param {Mode} mode
   */
  constructor(mode) {
    this.mode = mode;
  }

  async build() {
    const build = new Build();
    const errors = [];

    const fileSources = {};
    const addFile = (path, contents, source) => {
      if (Object.hasOwn(build.files, path)) {
        errors.push(`${source}: ${path} is already used by ${fileSources[path]}`);
        return;
      }
      build.files[path] = contents;
      fileSources[path] = source;
    };

    // In development, "Try this extension" links should load the local copy.
    const origin = this.mode === "development" ? `http://localhost:${DEVELOPMENT_PORT}` : SITE_URL;

    for (const file of listFiles(staticRoot)) {
      addFile(`/${file}`, fs.readFileSync(pathUtil.join(staticRoot, file)), `static/${file}`);
    }
    addFile(
      "/assets/scratchblocks.js",
      fs.readFileSync(fileURLToPath(import.meta.resolve("@turbowarp/scratchblocks"))),
      "@turbowarp/scratchblocks"
    );

    const pages = [];
    for (const file of listFiles(docsRoot)) {
      if (!file.endsWith(".md")) continue;
      const name = `docs/${file}`;
      const sourcePath = pathUtil.join(docsRoot, file);
      const { frontMatter, markdown } = parseFrontMatter(fs.readFileSync(sourcePath, "utf-8"), name);
      const id = file.replace(/\.md$/, "");
      const route = (frontMatter.slug || `/${id}`).replace(/(.)\/$/, "$1");
      pages.push({
        id,
        name,
        sourcePath,
        route,
        frontMatter,
        markdown,
        links: [],
        headingIds: [],
      });
    }

    const pagesById = Object.fromEntries(pages.map((page) => [page.id, page]));
    const pagesByRoute = Object.fromEntries(pages.map((page) => [page.route, page]));
    const pagesByFile = Object.fromEntries(pages.map((page) => [page.sourcePath, page]));

    // Strings are page IDs, objects are categories like {"label": "...", "link": "page ID", "items": [...]}
    const sidebar = JSON.parse(fs.readFileSync(sidebarPath, "utf-8"));
    const checkSidebar = (items) => {
      for (const item of items) {
        if (typeof item === "string") {
          if (!pagesById[item]) errors.push(`sidebar.json: unknown page ${item}`);
        } else {
          if (item.link && !pagesById[item.link]) errors.push(`sidebar.json: unknown page ${item.link}`);
          checkSidebar(item.items);
        }
      }
    };
    checkSidebar(sidebar);
    // The templates can't render an invalid sidebar
    if (errors.length) {
      throw new Error(`Build failed:\n${errors.map((error) => ` - ${error}`).join("\n")}`);
    }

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
          const path = `/assets/docs/${pathUtil.relative(docsRoot, file).split(pathUtil.sep).join("/")}`;
          // Multiple pages can use the same image
          if (!Object.hasOwn(build.files, path)) {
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

    // Search results with the same score are shown in sidebar order, then the pages not in the sidebar.
    const searchOrder = new Set();
    const addToSearchOrder = (items) => {
      for (const item of items) {
        if (typeof item === "string") {
          searchOrder.add(item);
        } else {
          if (item.link) searchOrder.add(item.link);
          addToSearchOrder(item.items);
        }
      }
    };
    addToSearchOrder(sidebar);
    for (const page of pages) {
      searchOrder.add(page.id);
    }
    addFile(
      "/search-index.json",
      JSON.stringify(
        Array.from(searchOrder, (id) => ({
          title: pagesById[id].title,
          route: pagesById[id].route,
          sections: pagesById[id].searchSections,
        }))
      ),
      "search index"
    );

    const renderPage = (data) =>
      renderTemplate("page.ejs", {
        siteURL: SITE_URL,
        sidebar,
        pages: pagesById,
        description: "",
        noindex: false,
        usesScratchblocks: false,
        ...data,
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
        routes: pages.map((page) => page.route).sort(),
      }),
      "sitemap"
    );

    for (const page of pages) {
      for (const link of page.links) {
        const target = pagesByRoute[link.route];
        if (!build.getFile(link.route)) {
          errors.push(`${page.name}: broken link ${link.href}`);
        } else if (target && link.hash && !target.headingIds.includes(link.hash)) {
          errors.push(`${page.name}: link ${link.href} goes to missing heading #${link.hash}`);
        }
      }
    }

    if (errors.length) {
      throw new Error(`Build failed:\n${errors.map((error) => ` - ${error}`).join("\n")}`);
    }

    return build;
  }

  async tryBuild() {
    const start = new Date();
    process.stdout.write(`[${start.toLocaleTimeString()}] Building... `);

    try {
      const build = await this.build();
      const time = Date.now() - start.getTime();
      console.log(`done in ${time}ms`);
      return build;
    } catch (error) {
      console.log("error");
      console.error(error);
    }

    return null;
  }

  async startWatcher(callback) {
    await callback(await this.tryBuild());
    let isBuildInProgress = false;
    let wasBuildRequestDuringBuild = false;

    chokidar
      .watch([docsRoot, staticRoot, sidebarPath, redirectsPath, templatesRoot], {
        ignoreInitial: true,
      })
      .on("all", async () => {
        if (isBuildInProgress) {
          wasBuildRequestDuringBuild = true;
        } else {
          isBuildInProgress = true;

          do {
            wasBuildRequestDuringBuild = false;
            await callback(await this.tryBuild());
          } while (wasBuildRequestDuringBuild);

          isBuildInProgress = false;
        }
      });
  }
}

export default Builder;
