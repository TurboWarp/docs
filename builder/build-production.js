import * as pathUtil from "node:path";
import { build, exportFiles } from "./builder.js";

const outputDirectory = pathUtil.join(import.meta.dirname, "../build");

await exportFiles(build("production"), outputDirectory);
console.log(`Built to ${outputDirectory}`);
