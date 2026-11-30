# Linky

Linky is a local-first relationship map. Add relatives, friends, and acquaintances
to a graph centered on **Me**. Linky runs in the browser, stores your data in the
current browser profile, and follows the operating system's light or dark theme.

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

1. Choose **Add Relative**, **Add Friend**, or **Add Acquaintance**.
2. Enter a display name. For a relative, you can also enter a kinship label
   such as `Mother` or `Cousin`.
3. Select a person on the graph to edit their name or category. Choose **Delete**
   and confirm to remove both their card and its connection.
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

## Back up and restore your graph

Choose **Export JSON** to download `linky-backup.json`. The file contains the
names and relationship details shown in the graph.

To restore it, choose **Import JSON**, select the file, review the number of
relationships, and choose **Replace graph**. Import replaces the entire graph,
including when importing an empty backup. An invalid file leaves your graph
intact.

Version 1 backups have a `version` field and a `people` array. Each entry has a
unique non-empty `id`, a `displayName`, and a `category` of `relative`,
`friend`, or `acquaintance`. Relatives can also have a `kinshipLabel`. Linky
rebuilds the **Me** node and its edges from those entries.

```json
{
  "version": 1,
  "people": [
    {
      "id": "person-1",
      "displayName": "Alex",
      "category": "relative",
      "kinshipLabel": "Cousin"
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

Linky uses React, TypeScript, Vite, Chakra UI, Zustand, React Flow, and Workbox
through Vite PWA.

## License

[MIT](LICENSE)
