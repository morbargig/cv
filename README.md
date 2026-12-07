# Mor Bargig CV

[Website](https://morbargig.github.io/cv/) · [CI/CD](https://github.com/morbargig/cv/actions/workflows/ci-pages.yml)

A small Vite + TypeScript site. No UI framework, backend server, or framework
runtime. The public page shows three independent PDF versions and one Open PDF
link. The viewer fills the available browser space. On mobile, PDF.js renders pages
edge-to-edge at device width and recalculates on orientation/width changes.
Desktop keeps the native PDF viewer. The mobile engine and worker are lazy-loaded;
font, CMap and WASM support files are generated from installed dependencies.

## Develop

Use Node.js 22.22.2+ and Java 21 for Database emulator tests.

```sh
npm ci
npm start
```

```sh
npm test             # DOM, authentication, uploads, validation, and rule merging
npm run test:rules   # real Firebase Database emulator; no production writes
npm run build        # strict TypeScript checks and production bundle
npm run preview      # inspect the built site
```

## Code map

- `src/main.ts`: page shell and hash navigation.
- `src/cv.ts`, `src/pdf.ts`, `src/viewport.ts`: public PDF selection, validation, sizing.
- `src/mobile-pdf.ts`: lazy mobile PDF rendering at device width; desktop uses the native viewer.
- `src/admin/admin.ts`: lazy-loaded sign-in and editor access check.
- `src/admin/auth.ts`: verified owner session and Google token policy.
- `src/admin/editor.ts`: separately lazy-loaded upload controls.
- `src/config.ts`: public Firebase web-app identifiers and existing English fallback.
- `firebase/`: owner-only rule fragment, isolated emulator config, deployment notes.

Database rules enforce verified Google sign-in as `morbargig@gmail.com`.
Client checks are additional UI restrictions. The editor bundle is requested only
after owner authentication. The public bundle imports no Firebase SDK; the build
fails if admin/Firebase code enters its static import graph. Filenames from the
database are inserted as text, never HTML. The editor fetches metadata only.

## Publishing

GitHub Actions installs the lockfile, runs client and Database emulator tests,
builds, then publishes `dist/` on successful `master` runs. Pull requests never
deploy. Pages uses the `github-pages` environment, restricted to `master`, with
short-lived workflow permissions. A live revision check verifies the exact commit.

The original [angular-cv repository](https://github.com/morbargig/angular-cv) is a
separate backup of the old application. This project does not modify that source.

Firebase rule deployment remains separate: export existing rules, safely merge
the CV fragment, review, then deploy. See [Firebase notes](firebase/README.md).
The PDFs and database paths are preserved. No billing changes or file migration
are performed. Realtime Database remains a temporary 5 MiB-per-PDF workaround
until object storage billing/provider is decided.

Real owner sign-in, production uploads and deployed-rule enforcement still need
account-backed verification. Local/emulator tests do not prove those steps.
