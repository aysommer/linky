# Linky for macOS

Linky uses SwiftUI controls in an AppKit window. The graph is drawn with
Core Graphics. Its light and dark colors, Geist font, card dimensions, and
graph routing follow the web app.

## Build

Use macOS 14 or later and the Xcode command-line tools. Run the build from the
repository root.

```sh
apps/macos/build.sh
open apps/macos/dist/debug/native/Linky.app
```

Build a Universal 2 app with both Intel and Apple Silicon slices.

```sh
apps/macos/build.sh release universal
open apps/macos/dist/release/universal/Linky.app
```

The script prints each build step. Swift may take a few minutes per
architecture without printing updates, especially for a Release build.
Use the default Debug build above to compile for just your Mac.

The script uses an ad hoc signature for local development.

## Use the graph

Choose a layer in the toolbar. Click a relationship card to edit it, or use
secondary click for Edit and Delete. Drag or scroll to pan. Pinch or use the
controls in the lower-left corner to zoom or fit the graph.

In Settings, choose a theme and language or open the JSON backup tools. Linky
reads version 1 to 3 backups and exports version 3. It shows the relationship
count and asks for confirmation before replacing the graph.

The graph and preferences are stored in
`~/Library/Application Support/Linky/state.json`. The native app reads this
file from previous versions. If the file is unreadable, restore a JSON
backup in Settings. Linky copies the original before writing the replacement.

## Verify the app

The macOS workflow builds a Universal 2 app and runs it on Intel and Apple
Silicon. The smoke checks cover native startup, family and social layout,
saved preferences, relaunch, and a JSON import and export round trip.

```sh
apps/macos/dist/release/universal/Linky.app/Contents/MacOS/Linky --smoke-test
```
