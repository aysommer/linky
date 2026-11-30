# Linky

Linky is a local-first relationship map. Add relatives, friends, and acquaintances
to a graph centered on **Me**. Linky runs in the browser, stores your data in the
current browser profile, and follows the operating system's appearance by default. Choose System, Light,
or Dark under **Settings**.

Choose English or Russian under **Settings**. Linky remembers your choice in
the current browser profile. On first launch, it uses Russian when the browser
prefers Russian and English otherwise.

The native WinUI 3 application lives in [apps/windows](apps/windows/README.md).

## Run locally

Use Node.js 24 LTS and npm.

```sh
git clone https://github.com/aysommer/linky.git
cd linky
npm ci
npm run dev
```

Open the URL Vite prints. The development server is for editing and live reload.
Use a production build to try installation and offline behavior.

```sh
npm run build
npm run preview
```

The build produces a static site in `dist/`. Serve it from the root of an HTTPS
origin for deployment. Preview on localhost supports PWA testing.

## Use the graph

1. Select the **Relatives** or **Friends & acquaintances** layer, then choose
   the corresponding add action. Each layer has its own graph centered on **Me**.
   In the family tree, ancestors appear above **Me**, children and later
   generations appear below, and other relatives appear to the sides.
2. Enter a display name and choose a relationship type for relatives. The Father
   and Mother types can each be assigned once. Friends and acquaintances can
   have an optional four-digit meeting year. For grandparents, grandchildren,
   and later generations, choose a **Family branch** to connect through an
   existing relative. A dashed line marks a branch with no intermediate
   relative assigned.
3. Select a person to edit their details, or right-click their card to open
   the **Edit** and **Delete** menu. Confirm deletion to remove the card and
   its connection.
4. Drag the canvas to pan. Use the graph controls to zoom or fit the graph.
   You can also use Tab to reach toolbar actions and person cards, then press
   Enter or Space to activate them.

Changes are saved automatically in the current browser profile. Clearing site
data removes the saved graph. Separate origins, browsers, and profiles keep
separate copies.

## Install and use offline

1. Open a production build online and wait for it to finish loading.
2. Use your browser's install action, if available. On iOS Safari, use
   **Share** and then **Add to Home Screen**.
3. Reopen Linky without a connection. Relationship editing and JSON backups
   are available offline once the app has cached its files.

To verify offline behavior locally, open the preview, wait for the service
worker to activate in browser developer tools, switch the browser offline,
then reload. Add or edit a relationship and reload again to verify persistence.

## Update the installed app

Open **Settings → App updates → Check for updates** while online. If a
new version is ready, choose **Update Linky** in Settings or in the header.
Linky reloads once the new version is active. Saved relationships and
preferences remain in the current browser profile.

If you installed Linky before the update controls were available, close all
Linky tabs and app windows, then reopen it online to receive the new controls.

## Back up and restore your graph

Choose **Settings**, then **Export JSON**, to download `linky-backup.json`. The file contains the
names and relationship details shown in the graph.

To restore it, open **Settings**, choose **Import JSON**, select the file, review the number of
relationships, and choose **Replace graph**. Import replaces the entire graph,
including when importing an empty backup. An invalid file leaves your graph
intact.

Version 3 backups have a `version` field and a `people` array. Each entry has a
unique non-empty `id`, a `displayName`, and a `category` of `relative`,
`friend`, or `acquaintance`. Relatives can have a `kinshipType`, and friends
and acquaintances can have a numeric `meetingYear`. A relative's optional
`lineageViaId` points to the intermediate relative. Version 1 and 2 backups
are still accepted. Older free-form `kinshipLabel` values remain visible until
you choose a type. Linky rebuilds the **Me** node and edges for each layer.

```json
{
  "version": 3,
  "people": [
    {
      "id": "person-1",
      "displayName": "Alex",
      "category": "relative",
      "kinshipType": "Cousin"
    }
  ]
}
```

## Contribute

Fork the repository, create a branch, and open a pull request describing your
change and how you verified it. Keep code comments and documentation in English.

Run `npm test` and `npm run build` before submitting. For UI changes, check the
graph and dialogs at desktop and mobile widths, in both system themes, and
with keyboard navigation.

Linky uses React, TypeScript, Vite, Base UI, Zustand, React Flow, and Workbox
through Vite PWA.

## License

[MIT](LICENSE)
