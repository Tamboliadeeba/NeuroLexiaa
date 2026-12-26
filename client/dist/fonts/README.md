# Font files for NeuroLexia

Place the following woff2 font files in this directory before running the app:

| Filename | Source |
|---|---|
| `OpenDyslexic-Regular.woff2` | https://opendyslexic.org (SIL Open Font License) |
| `OpenDyslexic-Bold.woff2` | https://opendyslexic.org |
| `AtkinsonHyperlegible-Regular.woff2` | https://brailleinstitute.org/freefont (Open Font License) |
| `AtkinsonHyperlegible-Bold.woff2` | https://brailleinstitute.org/freefont |
| `NotoSansDevanagari-Regular.woff2` | https://fonts.google.com/noto (SIL Open Font License) |

The app will fall back to system fonts if these files are not present.
CSS @font-face declarations are in `client/src/styles/globals.css`.
