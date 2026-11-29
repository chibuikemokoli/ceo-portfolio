# Portfolio: static HTML/CSS/JS with JSON content and Sveltia CMS

All content lives in `content/*.json`. `build.js` (no dependencies) turns the JSON and `templates/` into finished HTML in `dist/`. Vercel runs it on every deploy (see `vercel.json`).

## Move your existing repo over
1. Copy these into your repo: `build.js`, `vercel.json`, `.gitignore`, `content/`, `templates/`, `admin/`, `assets/css/site.css`, `assets/js/site.js`.
2. Keep your existing `assets/img/` and `assets/pdf/`.
3. Delete the old pages (`index.html`, `about.html`, `work.html`, ...), `webpack.config.js`, `assets/test.txt`, `assets/js/speed-insights.js` and the old CSS/JS libraries. Speed Insights now loads from the `<script>` in `templates/partials/head.html` (enable it in the Vercel dashboard).
4. Test locally: `node build.js`, then open the files in `dist/`.
5. In `admin/config.yml`, confirm the `repo:` line (your GitHub username and repo name).
6. Push to GitHub. Vercel uses the build command and output folder from `vercel.json`.

## Editing content (CMS)
Open `/admin` on the live site and sign in with a GitHub fine-grained personal access token (this repo only, Contents read/write). Every save is a commit, and Vercel redeploys in about a minute. You can also edit the JSON files directly.

## Still to fill in
- **Results:** every project's `result` is empty. Add one line per project and it appears on the card.
- **Experience:** `content/experience.json` is empty, and the section is hidden until it has entries. For NDA work, describe the client by sector, not by name.
- **Screenshots:** Jonkay, Hero Ports, Cure Threads and both systems have no image yet (a letter placeholder shows).
- **Testimonials:** two avatars still point at other sites' domains. Download them into `assets/img/` and update the path.
- **Blog:** the sample post is a hidden draft. Set `draft` to false once a post is real.
- **FAQ:** not migrated yet.
