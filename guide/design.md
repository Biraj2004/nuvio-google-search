# Design Specifications

## Philosophy

The Nuvio for Google Search interface adheres to strict design standards:
- **No Emojis**: Visual clarity is achieved using crisp typography, official brand iconography, and structured layouts. No emojis are permitted anywhere in the UI or codebase.
- **Unslop Aesthetics**: Zero visual clutter, no bloated marketing buzzwords, and no generic artificial aesthetics.
- **Native Alignment**: Injected components match Google Search Knowledge Panel typography, borders, and colors in both light and dark modes.
- **Authentic Branding in Search**: Injected Google Search results feature the official Nuvio streaming provider icon (`nuvio-provider-*.png`) to provide immediate, trusted recognition alongside other streaming platforms.
- **Copyright-Safe Extension Identity**: The browser extension package (`chrome://extensions/`, toolbar popup, and extension stores) utilizes a modified, bespoke mark (`icon-*.png` and `logo.png`). It reimagines the Nuvio stream concept by integrating a sleek search lens / discovery motif in Nuvio's brand colors (deep navy `#0d101e`, cyan `#40d0e8`, and violet `#b64df5`), ensuring 100% original, copyright-compliant open-source distribution.

## Watch on Nuvio Shortcut

- Fixed at the lower trailing corner, with space for device safe areas.
- The 44px-high desktop pill shows the Nuvio icon and “Watch on Nuvio”.
- Viewports up to 600px wide or 420px high use a 44px square target with the same accessible name.
- The shortcut hides when scrolling down past 250px and returns on upward scroll. Keyboard focus also reveals it.
- The capsule uses a deep neutral surface, pale label, quiet violet border, and visible keyboard focus outline.
