const path = require('path');
const webpack = require('webpack');
const CopyPlugin = require("copy-webpack-plugin");

/** @typedef {import('webpack').Configuration} WebpackConfig */

/** @type WebpackConfig */
const webviewConfig = {
  mode: 'none',
  target: 'web',
  entry: {
    webview: './src/webview/index.tsx'
  },
  output: {
    filename: '[name].js',
    path: path.join(__dirname, './dist'),
    libraryTarget: 'var',
    library: 'webview'
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.json', '.css'],
    fallback: {
      "path": require.resolve("path-browserify"),
      "fs": false,
      "crypto": false // sql.js might need this or we mock it
    }
  },
  module: {
    noParse: /sql-wasm\.js/,
    rules: [
      {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: /node_modules/
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader']
      },
      // Handle sql.js wasm file if needed in webview, but we'll run logic in extension host mostly
      // or if we run it in webview, we need to copy the wasm file.
      // Let's decide: Run DB logic in Extension Host (Node) or Webview?
      // Extension Host is better for File I/O (reading the .db file).
      // Webview is better for UI.
      // So Extension Host reads file -> sends data to Webview.
      // Webview sends queries -> Extension Host executes -> sends results back.
      // This avoids sending the whole DB file to the webview.
      // So sql.js should be in Extension Host.
    ]
  },
  plugins: [
    new webpack.ProvidePlugin({
      process: 'process/browser', // polyfill process for React 18 if needed
    }),
  ]
};

/** @type WebpackConfig */
const extensionConfig = {
  mode: 'none',
  target: 'node', // Extension host
  entry: {
    extension: './src/extension.ts'
  },
  output: {
    filename: '[name].js',
    path: path.join(__dirname, './dist'),
    libraryTarget: 'commonjs',
    devtoolModuleFilenameTemplate: '../../[resource-path]'
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.json'],
    fallback: {
      // sql.js in node needs nothing special usually, but let's see
    }
  },
  module: {
    noParse: /sql-wasm\.js/,
    rules: [
      {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: /node_modules/
      }
    ]
  },
  externals: {
    'vscode': 'commonjs vscode', // Ignored because provided by VS Code
  },
  plugins: [
    new CopyPlugin({
      patterns: [
        { from: 'node_modules/sql.js/dist/sql-wasm.wasm', to: '.' }
      ],
    }),
  ],
  node: {
    __dirname: false
  }
};

module.exports = [webviewConfig, extensionConfig];
