# Carnatic Music Notation Typesetter 3.0

Typeset Carnatic music notation (swaras, lyrics, tala markers, speed lines, gamakas) in English, English with diacritics, Sanskrit, Telugu, Kannada, Malayalam and Tamil, and **read handwritten notation from a photo**. It runs as a website and as a desktop app for Windows, macOS and Linux.

> **Credit:** the Carnatic Music Notation Typesetter and its input format were created by **Arun K** ([original project](https://sourceforge.net/projects/cmnt/), [his page about it](http://arunk.freepgs.com/wordpress/cm-typesetter/about/)). This is an **unofficial, community-maintained rebuild** of his v1.5 Beta, made because the original site is no longer maintained. It is not affiliated with or endorsed by Arun K. See [NOTICE.md](NOTICE.md) for full credits and the list of changes.

**Live site:** https://carnatic-typesetter.onrender.com

It reads the **same input format** as the original, so notation files written for the old site open unchanged.

- **Built with** React and TypeScript (Vite), with a framework-independent, fully typed notation engine.
- **Design** follows Apple's Human Interface Guidelines: a unified title bar and toolbar, text and notation side by side, light and dark mode, sheets for dialogs, and a phone layout that switches between Notation and Text.
- **Read Photo** turns a photo or scan of handwritten or printed notation (English letters, Tamil, Telugu, Kannada, Malayalam or Devanagari) into editable input, using an AI model of the user's choice: their own API key for Claude, Gemini (free tier), OpenAI or OpenRouter, or no key at all by pasting into the AI chat app they already use.
- **Manual:** `docs/manual.html`, with live rendered examples.

## Project layout

```
index.html               editor page (Vite entry)
docs/manual.html         manual page (Vite entry); examples rendered by src/manual.ts
src/
  engine/                the notation engine (no React; usable on its own)
    types.ts             document model
    parser.ts            reads the input (v1.5 syntax + extensions)
    layout.ts            breaks notation into rows against the tala
    render.ts            draws the page: measures text, aligns columns, scales to fit
    talas.ts             all 35 suladi talas, capu talas, Adi variants
    translit.ts          Unified Transliteration Scheme -> IAST / Devanagari / Telugu / Kannada / Malayalam / Tamil
    heading.ts           Heading directive: attributes and Wiky-style formatting
    examples.ts          the Examples menu
  app/App.tsx            the editor: layout, commands, files, autosave, desktop bridge
  components/            title bar toolbar, editor, preview, splitter, issues badge, modal, toast
  dialogs/               New song, Assist, Examples, Share, Read Photo, Settings, confirm
  recognition/           Read Photo: prompt, AI services (providers.ts), image preparation, settings
  lib/                   alignment, TAB completion, share links, storage, desktop bridge types
  styles/                notation.css (the page), app.css (the editor), fonts.css
  assets/fonts/          bundled fonts, three styles per language: Noto Serif, Anek (sans), Nunito + Baloo (rounded); SIL OFL
desktop/                 Electron main process and preload (desktop app)
build/                   app icon
tests/                   Vitest tests (engine, Read Photo with a simulated API, Align/TAB)
Dockerfile, deploy/      web container (nginx); render.yaml deploys it on Render
.github/workflows/       pages.yml -> GitHub Pages; desktop.yml -> Windows/Mac/Linux installers
```

## Developing

Needs Node.js 20 or newer.

```
npm install
npm run dev          # editor at http://localhost:5173 with live reload
npm test             # 33 tests
npm run typecheck    # TypeScript
npm run build        # production website into dist/
npm run preview      # serve dist/ locally
npm run app          # build and run the desktop app
```

## Publishing the website

The site is a static build in `dist/`.

- **Render (set up):** `render.yaml` is a Blueprint for a free **static site** on Render's CDN: always on, no cold starts. On [render.com](https://render.com), choose **New → Blueprint** and pick this repository.
- **Deploying:** every merge or push to `main` or `dev` runs `.github/workflows/deploy.yml`: the tests and the build, then Render's deploy hook, then it waits until the live site shows the new version (a red ✗ in the Actions tab if anything fails). One-time setup: copy each Render service's deploy hook URL (Settings → Deploy Hook) into a GitHub repository secret: `RENDER_DEPLOY_HOOK` for the stable site, `RENDER_DEV_DEPLOY_HOOK` for the dev site. It can also be run by hand: Actions → Deploy → Run workflow.
- **Docker anywhere** (the site in an nginx container, for hosts that run containers): `docker build -t cmnt .` then `docker run --rm -p 8080:10000 cmnt`, and open http://localhost:8080. The container listens on `$PORT` (default 10000) and answers `/healthz` for health checks.
- **GitHub Pages:** go to **Settings → Pages**, set **Source** to **GitHub Actions**, then run **Actions → Website → Run workflow** (`.github/workflows/pages.yml`).
- **Netlify / Cloudflare Pages:** build command `npm run build`, output directory `dist`.
- **Any other host (e.g. freepgs):** run `npm run build` and upload the contents of `dist/`. To keep the old address working, upload into `cmntv15b/cmnt/` and add a `newsong.html` containing `<meta http-equiv="refresh" content="0; url=index.html">`.

The build uses relative paths, so it works in any folder.

## Stable and dev sites

There are two copies of the site:

| Site | Branch | Address | For |
|---|---|---|---|
| Stable | `main` | https://carnatic-typesetter.onrender.com | everyone |
| Dev | `dev` | https://carnatic-typesetter-dev.onrender.com | trying changes before they go out |

The dev site shows an orange **Dev** badge next to the app's name and "Dev ·" in the window title. Each site keeps its own saved settings and offline copy, since they are different addresses.

How a change goes out:

1. Each change is made on its own branch, with a pull request into **`dev`**.
2. Once merged, it is live on the dev site, to try and to share with testers.
3. When the dev site is ready to go out, open a pull request from **`dev` into `main`** and merge it. The stable site then updates.

A small fix can still go straight to `main`. Merge `main` back into `dev` afterwards so the two stay in step.

## Install and offline

On the website the typesetter is an installable web app: Chrome and Edge show an **Install** button, iPhone/iPad use **Share → Add to Home Screen**. A service worker (`src/sw-template.js`, filled in by `vite.config.ts` at build time) keeps the app and its default fonts on the device, so it works offline; the optional Sans/Rounded fonts are cached when first used. Pages are fetched network-first, so a new deploy shows up on the next visit.

## Desktop app

The same editor in a native window ([Electron](https://www.electronjs.org/)), plus:

- **Real files:** Open, Save and Save As, plus Open Recent. Files save as `.cmnt` (plain text, so old `.txt` files open too). Double-clicking a `.cmnt` file opens it, and you can drag a file onto the window.
- **PDF and printing:** Export PDF (⌘/Ctrl+E) and native Print (⌘/Ctrl+P).
- **Menus** with keyboard shortcuts, and several windows at once. On macOS the toolbar is the title bar, with the traffic lights inset.
- **Safety:** a "Save changes?" prompt when closing, and crash recovery (unsaved work comes back after a crash).
- **Secure key storage:** the Read Photo API key is encrypted by the operating system (Keychain on macOS, Data Protection on Windows).

**Getting installers:** in the GitHub repository, open **Actions → Desktop apps → Run workflow**. After about 10 minutes the run page has a Windows installer and portable `.exe`, Mac `.dmg` files (Apple Silicon and Intel), and Linux `.AppImage`/`.deb` files. Pushing a tag such as `v3.0.1` also publishes them as a GitHub Release. Bump `"version"` in `package.json` first.

**Unsigned builds:** the apps aren't code-signed (that needs paid certificates), so the first launch shows a warning. On Windows, click **More info → Run anyway**. On macOS, try to open the app, then go to **System Settings → Privacy & Security → Open Anyway**. Adding certificates as repository secrets (listed at the top of `desktop.yml`) makes the workflow sign and notarise automatically.

Build locally with `npm run dist:win`, `npm run dist:mac` (on a Mac only) or `npm run dist:linux`; output goes to `release/`.

## Read Photo (handwriting recognition)

How it works:

1. The photos are rotated if needed, scaled to at most 2,576 px on the long edge and sent with instructions describing this input format (`src/recognition/prompt.ts`) to the service the user chose: Claude (Anthropic), Gemini (Google), OpenAI or OpenRouter.
2. The reply is checked with the typesetter's own parser. If it has problems, the model is asked once to correct them.
3. The user reviews the text next to the photo and a live preview, then inserts it.

- **Switched off for now:** reading with an API key is built but hidden. Build with `VITE_PHOTO_API=on` (for example in the Render environment) to show it; until then Read Photo only offers the AI chat apps (`src/recognition/apps.ts`).
- **No API key:** "My AI chat app" gives the user the same instructions to paste into Claude, ChatGPT, Gemini or similar, with their photo. They paste the reply back to be checked and reviewed the same way. Nothing is sent anywhere by the site.
- **API keys:** each user supplies their own, one per service. Without one, nothing is sent anywhere.
- **Models:** each service has a short list of suggestions (`PROVIDERS` in `src/recognition/providers.ts`). "Find models" fetches the live list from the service, and any model ID can be typed in, so new models work without a code change.
- **Cost:** a page costs a few US cents with the recommended paid models. Gemini has a free tier, and OpenRouter has some free models.
- **Where the code is:** the requests for each service are built and read in `src/recognition/providers.ts`; the reading and correction round is in `recognize.ts`. The website's Content-Security-Policy allows connections only to those four services (`API_HOSTS`; `tests/headers.test.ts` keeps them in step).
- **Improving accuracy:** edit `SYSTEM_PROMPT` in `prompt.ts`. The tests check that its worked example is valid input.

## Maintaining it

- **Add an example:** append `{ id, title, text }` to `src/engine/examples.ts`. The tests check that it parses cleanly.
- **Add or swap a font style:** add the `@font-face` rules in `src/styles/fonts.css` (files in `src/assets/fonts`), then list the families in `src/engine/fonts.ts`.
- **Change the page's look:** edit `src/styles/notation.css`. The horizontal spacing values are in `SP` in `src/engine/render.ts`.
- **Change the editor's look:** edit `src/styles/app.css`. Colours are semantic variables at the top, with dark-mode values below them.
- **Add a tala:** edit `SPECIAL` / `SPECIAL_ALIASES` in `src/engine/talas.ts`.
- **Add a directive:** add a `case` in `parse()` in `src/engine/parser.ts`, document it in `docs/manual.html`, add it to `DIRECTIVES` in `src/lib/directives.ts` (for Assist and TAB completion), and give it a one-glance explanation in `src/lib/directive-tips.ts`.
- **Desktop behaviour:** edit `desktop/main.cjs`. The page talks to it only through `desktop/preload.cjs` (typed in `src/lib/desktop.ts`).
- **Updates:** update dependencies now and then (`npm outdated`, then `npm update`), and Electron in particular for security fixes. Run `npm test` and `npm run app` afterwards.

## Credits and licence

The original typesetter, its input format and the v1.5 Beta manual were created by **Arun K** and released under the GNU GPL v2 (https://sourceforge.net/projects/cmnt/). This rebuild's code was written from scratch to the same specification; it is free software under the same licence, the **GNU General Public License, version 2** (see `LICENSE`). Full credits and the list of changes are in [NOTICE.md](NOTICE.md). The bundled fonts (Noto Serif, Anek, Nunito and the Baloo 2 family) are under the SIL Open Font License 1.1 (`src/assets/fonts/OFL.txt`).
