# Linky

Linky keeps a family tree and a separate graph for friends and acquaintances.
The web app stores changes in the browser profile. The [Windows app](apps/windows/README.md)
stores its own copy. Move a graph between the two with a JSON backup.

## Build from the Windows menu

Run `build.bat` from the repository root. Use the arrow keys and Enter to
select Web or Windows application, then Development or Production. Press
Esc to quit the menu.

| Project | Development | Production |
| --- | --- | --- |
| Web | Starts Vite and opens the browser. | Builds `dist/` and opens the local production preview. |
| Windows | Builds and opens the Debug executable. | Builds a self-contained Release executable and opens it. |

Install Node.js 24 LTS for the web build. For WinUI, install the .NET and
Windows SDKs listed in the [Windows build instructions](apps/windows/README.md#build-from-source).
Windows builds use the host architecture. To build a different architecture
or skip opening the result, pass options directly.

```bat
build.bat -Target Web -Mode Production -NoOpen
build.bat -Target Windows -Mode Production -Platform ARM64 -NoOpen
```

`-NoOpen` skips the browser or app launch. Web development still runs the
dev server. Use Ctrl+C to stop a Vite server. The Windows menu builds an
unpackaged executable. See the [release instructions](apps/windows/README.md#prepare-a-release)
for MSIX packages.

## Run the web app

Install Node.js 24 LTS, then run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. To test the installable version locally,
run `npm run build` and `npm run preview`. Deploy the contents of `dist/` at
the root of an HTTPS origin.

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

Run `npm test` and `npm run build` before opening a pull request. For changes
to offline behavior, test the production preview after the service worker
activates. Take the browser offline, reload, edit a relationship, and
reload again to check that the change persists.

The web app uses React, TypeScript, Base UI, Zustand, and React Flow.
See [LICENSE](LICENSE) for the MIT license.
