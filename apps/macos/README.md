# Linky for macOS

The Swift and AppKit shell runs the shared React interface in WKWebView.
It serves assets from the app bundle and loads the graph without a web server.

## Build

Use macOS 14 or later, Node.js 24 LTS, and the Xcode command-line tools.
Run these commands from the repository root.

```sh
npm --prefix apps/web ci
apps/macos/build.sh
open apps/macos/dist/debug/native/Linky.app
```

Build a Universal 2 app with both Intel and Apple Silicon slices.

```sh
apps/macos/build.sh release universal
open apps/macos/dist/release/universal/Linky.app
```

The script uses an ad hoc signature for local development.

## Store and back up a graph

Linky saves the graph, language, and theme in
`~/Library/Application Support/Linky/state.json`. It reads any previously
saved WKWebView values when the native file lacks them. The app uses a
temporary copy while writing the file so an incomplete write does not
replace the previous state.

Use Settings to export a version 3 JSON backup through the system save
panel or read a version 1 to 3 backup through the open panel. Linky shows
the relationship count before replacing the graph. If the local file is
unreadable, restore a JSON backup in Settings. Linky preserves the original
in a separate file before applying the replacement.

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

## Keyboard and accessibility

Use Tab and Shift+Tab to move through controls. Use the arrow keys to change
the focused graph layer. On a focused relationship card, press Enter to
edit or Shift+F10 to open Edit and Delete. Use Escape to dismiss a menu or
dialog. The View menu changes the interface zoom without changing the
graph zoom controls.

The macOS workflow builds one Universal 2 app and runs that same bundle on
Intel and Apple Silicon. Its checks exercise the local-only graph, keyboard
menu, focus restoration, relationship edits and deletion, JSON backup, and
a compact window at 125 percent zoom.

For a VoiceOver check on a Mac, navigate from Settings to the group for
choosing the graph layer. Confirm that VoiceOver announces the selected
layer, the name on each focused card, the editor title and input labels,
and the two actions in the relationship menu. Cancel deletion and confirm
that focus returns to the card. Repeat in English and Russian. Compare the
graph and dialog layouts with the web app using the same viewport, theme,
language, and backup.
