const path = require("path");
const {merge} = require("webpack-merge");
const base = require("./webpack.base.config");

module.exports = env => {
  return merge(base(env), {
    entry: {
      modal: "./src/modal.js",
      receipt: "./src/receipt.js",
      error: "./src/error.js",
      doc: "./src/doc.js",
      app: "./src/app.js"
    },
    output: {
      filename: "[name].js",
      path: path.resolve(__dirname, "../app")
    }
  });
};
