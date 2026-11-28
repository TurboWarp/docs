import * as pathUtil from "node:path";
import Builder from "./builder.js";

const outputDirectory = pathUtil.join(import.meta.dirname, "../build");

const builder = new Builder("production");
const build = await builder.build();

await build.export(outputDirectory);
console.log(`Built to ${outputDirectory}`);
