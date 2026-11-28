import express from "express";
import Builder, { DEVELOPMENT_PORT } from "./builder.js";

let mostRecentBuild = null;
const builder = new Builder("development");
await builder.startWatcher((newBuild) => {
  mostRecentBuild = newBuild;
});

const app = express();
app.set("strict routing", true);
app.set("x-powered-by", false);

app.use((req, res, next) => {
  // If we don't tell the browser not to cache files, it does by default, and people will get confused when
  // changes aren't being applied if they don't do a reload without cache.
  res.setHeader("Cache-Control", "no-store");

  // Allows the editor to load the example extensions, same as GitHub Pages.
  res.setHeader("Access-Control-Allow-Origin", "*");

  next();
});

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return next();
  }

  if (!mostRecentBuild) {
    res.contentType("text/plain");
    res.status(500);
    res.send("Build Failed; See Console");
    return;
  }

  let file = null;
  try {
    file = mostRecentBuild.getFile(decodeURIComponent(req.path));
  } catch {
    // Malformed percent-encoding
  }
  if (!file) {
    file = mostRecentBuild.getFile("/404.html");
    res.status(404);
  }

  res.contentType(file.type);
  res.send(file.contents);
});

app.listen(DEVELOPMENT_PORT, (error) => {
  if (error) {
    throw error;
  }
  console.log(`Development server is ready on http://localhost:${DEVELOPMENT_PORT}/`);
});
