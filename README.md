# PocketAlbum · Field Guide

Run with Node.js 24 and the project dependencies. The app includes an Express server, a React client and a sample collection in SQLite. Run the commands from the project directory.

```sh
npm install
POCKETALBUM_AUTH_MODE=preview npm run dev
```

Open [PocketAlbum](http://127.0.0.1:3000/). Select the eye beside **Browse albums** for the coin guide. Press it again for the original banners. The browser remembers this choice for coin and commemorative series. Duplicate series from the two imports share a single album. Existing coins retain their original issue IDs.

The separate local production preview in `work/local-preview` needs its frontend synced after a build. Run `npm run build` followed by `npm run preview:sync`, then refresh the browser. The sync leaves the preview database untouched.

Series are listed by their first minting year. Album slots, Quick Add results, collection searches and **All coins** run from oldest to newest. Undated colonial pieces appear last. **Recently added** keeps the four newest additions.

## Album layout

Use **Add another** beside a filled date to save another coin with its own photos and grade. Each date slot counts once toward completion regardless of how many copies you own.

Select your profile, then **Account settings**. **Show All Album** gives each coin a separate slot. **Stack Album** groups coins by all years or by the same date and mint using **Stack by**. Series open on the dated album grid. When stacking all years, select **View all years in one stack** to open that view. Open a stack to see a chronological list, then select a coin to view its photos and details. Layout saves automatically to your account. The date album and the varieties and errors album keep separate stacks.

Select a series to open its album. Select a date or a variety or error slot to view its coins or add one. **Back to album** closes the editor, and the denomination button returns to the series list. The browser Back button follows the same sequence.

From **All years**, select **Back to album** to return to the current series and page. The denomination button on that page takes you to the series list. **View all years in one stack** reopens the stack without changing your account settings.

## Varieties and errors

Open a series and choose **Varieties + Errors**. Select a date and mint, then choose **Variety** or **Error**. Pick a type from the list or choose **Other** to enter a custom name. Listed varieties can also have a reference number such as FS-101. Use **Add another** for more examples. The same choices are available in Quick Add. Only regular entries count toward date album completion. Coins saved before this update stay in the date album with their original labels.

## Reference photos

The images show a representative issue from the series’ first year. They are reference photos, separate from the owner's scans. The caption describes that issue and gives its nominal mint weight in grams. Bullion holdings are totaled separately in troy ounces.

See [image credits and reference guides](public/specimens/series/credits.txt). Of 97 distinct designs, 81 images ship with the app and 16 are linked to external sites for preview. Check usage rights or substitute licensed images before public distribution. An unavailable image falls back to its date.

## Facebook publishing on the local PC

In the admin profile menu, select **Facebook automation**. Verify the intended Page with a Page access token using the private field or the server environment. Keep credentials out of source control. Verification never publishes a post. Enable publishing separately. The connection lives in server memory. Restarting the server requires verification and activation again.

The running server checks for scheduled posts every 30 seconds. It uses collection votes for the weekly top three on Sunday at 00:00 UTC and separate coin votes for the daily winner at 15:00 UTC. Results with no votes are skipped. Welcomes are triggered by a first coin. Administrators can compose a Page post under **Page Connection**. Posts are text only. Private collections and sharing preferences are respected.

Local preview uses sample accounts and a profile switcher on a trusted machine only. Real account mode uses Firebase; see [authentication setup](AUTH_SETUP.md). Use a fresh staging database and migrate verified existing accounts explicitly before release.

## News refresh and hosting

The server checks enabled RSS and Atom sources on startup and every 15 minutes while it runs. The news page refreshes its displayed stories every five minutes while visible and when you return to it. New stories requiring approval remain pending until published by an administrator.

For production, complete [authentication setup](AUTH_SETUP.md), build with `npm run build` and start with `npm start` on Node.js 24. The host must keep the server running, allow outbound HTTPS, and provide persistent writable storage for SQLite. Set `POCKETALBUM_DB_PATH` to a file on that storage if needed. The host may set `PORT`. Source availability depends on the publisher. Check **News → Sources** for fetch errors and configure authorized RSS or Atom endpoints. Generic API endpoints are not imported by the RSS/Atom importer.

## Checks

```sh
npm run lint
npm run build
node --test tests/series.test.mjs tests/page-events.test.mjs
```

The publishing tests use a temporary database and simulated Meta responses. They send no public messages.
