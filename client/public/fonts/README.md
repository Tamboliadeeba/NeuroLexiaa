# Font files for NeuroLexia

All files are pre-built woff2 fonts from the [@fontsource](https://fontsource.org) npm packages.
They are committed to the repository so the app works offline without a build step or CDN.

## Files present

| Filename | Package | Version | License |
|---|---|---|---|
| `OpenDyslexic-Regular.woff2` | `@fontsource/opendyslexic` | 5.3.0 | SIL OFL 1.1 |
| `OpenDyslexic-Bold.woff2` | `@fontsource/opendyslexic` | 5.3.0 | SIL OFL 1.1 |
| `AtkinsonHyperlegible-Regular.woff2` | `@fontsource/atkinson-hyperlegible` | 5.1.1 | OFL 1.1 |
| `AtkinsonHyperlegible-Bold.woff2` | `@fontsource/atkinson-hyperlegible` | 5.1.1 | OFL 1.1 |
| `NotoSansDevanagari-Regular.woff2` | `@fontsource/noto-sans-devanagari` | 5.3.0 | SIL OFL 1.1 |
| `NotoSansDevanagari-Bold.woff2` | `@fontsource/noto-sans-devanagari` | 5.3.0 | SIL OFL 1.1 |

## Licenses

All fonts are licensed under the **SIL Open Font License 1.1** (OFL 1.1), which permits:
- Bundling with an application (commercial and non-commercial)
- Redistribution
- Modification (with renamed font name)

Full license text: https://openfontlicense.org/

## CSS

`@font-face` declarations are in `client/src/styles/globals.css`.
Font preload `<link>` tags are in `client/index.html`.

## Updating fonts

To update to a newer version, re-run the download commands in `scripts/download-fonts.ps1`
(or manually download from unpkg.com/@fontsource/...).
