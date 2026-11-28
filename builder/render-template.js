import * as fs from "node:fs";
import * as pathUtil from "node:path";
import ejs from "ejs";

const templatesRoot = pathUtil.join(import.meta.dirname, "templates");

/**
 * @param {string} name Template file name inside builder/templates, eg. "page.ejs"
 * @param {object} data
 * @returns {string}
 */
const renderTemplate = (name, data) => {
  const path = pathUtil.join(templatesRoot, name);
  const inputEJS = fs.readFileSync(path, "utf-8");
  return ejs.render(inputEJS, data, {
    // Needed for include()
    filename: path,
  });
};

export default renderTemplate;
