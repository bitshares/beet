const path = require("path");
const FriendlyErrorsWebpackPlugin = require("@soda/friendly-errors-webpack-plugin");

module.exports = env => {
  return {
    target: "electron-preload",
    entry: {
      preload: "./src/preload.js",
      preloadModal: "./src/preloadModal.js",
      preloadReceipt: "./src/preloadReceipt.js",
      preloadError: "./src/preloadError.js",
      preloadDoc: "./src/preloadDoc.js"
    },
    output: {
      filename: "[name].js",
      path: path.resolve(__dirname, "../app")
    },
    mode: env === "production" ? "production" : "development",
    node: {
      __dirname: false,
      __filename: false
    },
    externals: [],
    resolve: {
      extensions: ['*', '.js'],
      mainFields: ["preload"],
      alias: {
        env: path.resolve(__dirname, `../config/env_${env}.json`),
        '~': path.resolve(__dirname, '../src/')
      }
    },
    devtool: env === "production" ? false : "source-map",
    plugins: [
      new FriendlyErrorsWebpackPlugin({
        clearConsole: env === "development"
      })
    ]
  };
};
