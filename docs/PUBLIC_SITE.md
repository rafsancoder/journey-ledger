# Public copy of the welcome page

`npm run build:site` makes `dist-site/`: the welcome page and the demo video as plain static files.
It is **not** the application. It has no service behind it, no data, no "Open app" button and no
link to the private repository. It is meant for any static host.

## Link previews, favicon and the 404 page (Day 24)

The page has a title, a description, a favicon (`public/favicon.svg`) and, with `--url`, an Open Graph
and Twitter card with a 1200x630 image (`public/media/journeyledger-social.png`, made from the real demo
frame). Addresses that do not exist show a plain `404.html`. The build fails if any of these files is
missing.

## What is in it

| Included                                                                                    | Not included                                           |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Welcome page (3D scene, features, how it works), demo video, poster, captions, chapter JSON | The dashboard, the service, your data, runtime reports |
| The demo video is recorded on synthetic data only                                           | The raw silent capture (a working file)                |

The build then checks its own output and fails if a text file mentions the repository, the author's
handle or an e-mail address, or a local address (the one allowed text is the decorative label
`localhost:4180` drawn inside the 3D scene).

## Publish it (you do this; it needs your own account)

Either host is free for a site this size (about 3.4 MB). Creating the account and logging in are yours
to do; nothing here needs a password in the repository.

1. `npm run build:site -- --url https://YOUR-SITE.netlify.app` (use the address the host gave you; it is
   what makes link previews work, because preview images need a full address. Without `--url` the site
   still builds, just without the preview image and canonical address.)
2. **Netlify:** sign in, open **Add new site, Deploy manually** (drag and drop) and drop the `dist-site` folder.
   **Cloudflare Pages:** **Create application, Pages, Upload assets**, then upload the `dist-site` folder.
3. Open the address the host gives you. Check that the video plays and that **Features**, **How it works** and **Demo** scroll.

Anyone with the address can then watch the demo video. Check that you are happy with that first.

## After a change

Re-run `npm run build:site` and upload the folder again. If you re-record the video
(`npm run demo:video`), build again afterwards.
