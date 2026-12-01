# Linky for macOS

The Swift and AppKit shell runs the shared React interface in WKWebView.
It serves assets from the app bundle and loads the graph without a web server.

## Build

Use macOS 14 or later, Node.js 24 LTS, and the Xcode command-line tools.
Run these commands from the repository root.

```sh
npm ci
apps/macos/build.sh
open apps/macos/dist/debug/native/Linky.app
```

Build a Universal 2 app with both Intel and Apple Silicon slices.

```sh
apps/macos/build.sh release universal
open apps/macos/dist/release/universal/Linky.app
```

The script uses an ad hoc signature for local development. The app uses
WKWebView storage in this stage. Native data integration and distribution
are planned.

## Check startup

The app uses the web icon for Finder and the Dock. In the graph, two-finger
scrolling pans and pinching zooms. Secondary click and Control-click open
the relationship menu.

Pass `--smoke-test` to the executable to check startup, layer switching,
the relationship menu, zoom, and live appearance changes in WKWebView.
The app uses a temporary web data store for this check and exits with a
status code.

```sh
apps/macos/dist/release/universal/Linky.app/Contents/MacOS/Linky --smoke-test
```
