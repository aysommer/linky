# Linky

Linky keeps a family tree and a separate graph for friends and acquaintances.
The web app stores changes in the browser profile. The [Windows app](apps/windows/README.md)
stores its own copy. Move a graph between the two with a JSON backup.

## Build and install with the Linky menu

Install Node.js 24 LTS and run this command from the repository root on Linux,
macOS, or Windows. On Windows, you can also double-click `build.bat`.

```sh
node linky.mjs
```

Choose an application and action with the arrow keys and Enter. Press Esc to
quit. Web and Windows application appear on all three platforms. On Linux
and macOS, choosing Windows application opens the installer download option.
WinUI development and production builds run on Windows.

| Action | Web | Windows |
| --- | --- | --- |
| Development | Starts Vite and opens the browser. | Builds and starts the Debug executable. |
| Production | Builds `apps/web/dist/` and opens the production preview. | Builds and starts a self-contained Release executable. |
| Install | Opens the production preview so you can install the PWA in your browser. | Opens GitHub Releases. On Windows, you can also open a local installer. |

WinUI builds require the [.NET and Windows SDKs](apps/windows/README.md#build-from-source).
For a non-interactive build, pass the application and mode directly. Use
`--no-open` to skip the browser or application launch. Web development still
runs the Vite server. Press Ctrl+C to stop it.

```sh
node linky.mjs build web --mode production --no-open
node linky.mjs build windows --mode production --platform arm64 --no-open
```

To open a downloaded installer on Windows, pass its path with `--file`. This uses the
system installer and does not require a build SDK.

```sh
node linky.mjs install windows --file ./Linky.appinstaller
```

See the [Windows release instructions](apps/windows/README.md#prepare-a-release)
for signed MSIX packages.

A [macOS development build](apps/macos/README.md) is available from source.

## Run the web app

The source is in `apps/web/`, alongside `apps/windows/` and `apps/macos/`.
Run these commands from `apps/web/`.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. To test the installable version locally,
run `npm run build` and `npm run preview`. Deploy the contents of `dist/` at
the root of an HTTPS origin. On Vercel, use `apps/web` as the project root.

## Use the graph

Choose Relatives or Friends & acquaintances in the toolbar. Add a person to
the selected layer. For a relative, choose a kinship type. Father and Mother
can each be assigned once. Friends and acquaintances can have a four-digit
meeting year.

Ancestors appear above Me and descendants below. Use Family branch to link
an older or younger generation through an existing relative. A dotted line
marks a branch whose intermediate relative is unassigned.

Click a card to edit it. Right-click for Edit and Delete. Drag the canvas
to pan, or use the controls in the corner to zoom or fit the graph.
The Settings dialog contains the theme and language selectors. Linky starts
in Russian if the browser reports Russian and in English otherwise.

## Install and update the PWA

Open the production app online. Use the browser's install action or,
on iOS Safari, Share → Add to Home Screen. After the service worker finishes
caching the app, you can reopen Linky and work offline.

To look for a new build, open Settings → App updates → Check for updates.
Choose Update Linky when it appears. The app reloads after the new service
worker takes control. If an older installation has no update controls, open
it online, close all Linky tabs and windows, then reopen it.

## Back up a graph

Export JSON in Settings writes `linky-backup.json`. To restore a file, choose
Import JSON, review the person count, then choose Replace graph. An empty
backup clears the graph after confirmation. Invalid files leave it intact.

Both apps read backup versions 1 to 3 and write version 3. A person has an
`id`, a `displayName`, and a `category`. Relatives can have a `kinshipType`,
a legacy `kinshipLabel`, or a `lineageViaId`. Friends and acquaintances
can have a numeric `meetingYear`. The two test suites use the same
[backup fixtures](shared/contracts/backup/fixtures).

Clearing browser site data removes the local graph. Export a backup first
if you need to move to a new browser profile or site address.

## Verify changes

Run `npm test` and `npm run build` from `apps/web/` before opening a pull request. For changes
to offline behavior, test the production preview after the service worker
activates. Take the browser offline, reload, edit a relationship, and
reload again to check that the change persists.

The web app uses React, TypeScript, Base UI, Zustand, and React Flow.
See [LICENSE](LICENSE) for the MIT license.
