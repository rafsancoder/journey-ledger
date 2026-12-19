# Public copy of the welcome page

`npm run build:site` makes `dist-site/`: the welcome page and the demo video as plain static files.
It is **not** the application. It has no service behind it, no data, no "Open app" button and no
link to the app. It links only to the one public repository address. It is meant for any static host.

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

## Final checklist (Day 33)

The site is seven pages; `npm run build:site -- --url https://<your-site>.netlify.app` writes `dist-site/` with `index.html` and one folder per page (`product/`, `how-it-works/`, `security/`, `faq/`, `about/`, `contact/`), each with its own title and link-preview tags. Upload the whole `dist-site` folder (drop it on the site's Deploys page); do not upload `dist`.

1. Rebuild with the site's real address (the preview image and canonical addresses are built in).
2. Upload `dist-site`.
3. Open the live address on a computer and a phone: every menu page, the demo video, the four screenshots, the Contact email link.
4. Open `<address>/security/` directly: it must show the Security page, not the home page.
5. Only then decide on "Make public" in the host's settings. That choice is the owner's.
6. After it is public, paste one page address into a messaging app to see the real link preview.

The contact address is one line in `src/features/site/contact.ts`; change it, rebuild and upload to replace it.

The repository became public on 2026-12-18. The demo video's closing line ("Open the app, or follow the setup guide") now matches the site, which links to the code and the setup guide (the video still says "open the app", which the site cannot do).

## Search engines

The build writes `robots.txt` (allow all, points to the sitemap) and `sitemap.xml` (every page; only when built with `--url`). To appear in Google the owner adds the site in Google Search Console, verifies it, submits the sitemap and requests indexing of the home page; that needs their Google sign-in, and indexing takes days to weeks with no promise of rank. A custom domain would help ranking and is not done.

The file `public/googlee912f1fda5643e97.html` is Google Search Console's ownership proof for the Netlify address. It is public by design and must stay on the site for the verification to hold.

A second ownership file, `public/google3f74dc5f7b24c773.html`, was requested by Search Console later for the same address (the first one never completed verification). Keep both.
