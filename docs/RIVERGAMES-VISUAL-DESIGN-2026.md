# RiverGames — visual design system (2026)

## Art direction
Luxury Gaming Lounge: contemporary premium game-room presentation inspired by modern casino lounges and high-end mobile games. Never imitate 1980s arcade UI, pixel fonts, flat clip-art boards, generic browser buttons, or noisy neon overload.

The casino inspiration is visual only. Poker and card tables in the initial release are social games with non-redeemable, non-purchasable play tokens; no real-money betting or cash prizes.

## Shared visual language
- Deep midnight navy / petrol backgrounds with layered atmospheric gradients.
- Aqua and turquoise highlights to connect to RiverSpaceSignals; restrained champagne-gold accents for premium details.
- Glass-like floating panels, soft depth, fine borders, tasteful shadows and subtle ambient glow.
- Large, crisp game surfaces with clear contrast and generous touch targets.
- Modern geometric sans typography; no pixel or retro arcade fonts.
- Smooth transitions, subtle particle/light effects only where they improve feedback.
- Respect prefers-reduced-motion and provide a low-effects mode.
- Mobile-first responsive layouts; game board remains the visual hero, chat remains accessible.

## Game-specific presentation
- Chess: premium wood / obsidian / ivory board, sculpted pieces, clear legal-move indicators, optional 3D-style lighting without sacrificing legibility.
- Checkers: polished stone or lacquered board, tactile pieces, elegant capture feedback.
- Scala Quaranta and social poker: felt or satin table surface, refined cards, readable values, tasteful chip visuals. No cash, betting balances or cash-out affordances.
- Space Invaders Duo/Squad: contemporary sci-fi cockpit, luminous ships, layered starfield, crisp high-resolution effects and cooperative HUD; not pixel-art nostalgia.
- Casual games: bespoke boards, tactile pieces, short celebratory feedback and consistent typography.

## In-chat experience
- A premium game invitation card appears in the conversation with cover art, title, player mode, and Accept / Decline actions.
- Active game opens as a spacious embedded panel, not a tiny modal.
- A compact standby strip shows game cover, opponent, whose turn, and Resume.
- Minimize never destroys or resets the game state.
- Chat composer stays reachable; game and chat can coexist without overlapping controls.
- Random matchmaking and River AI are clearly identified before a player joins.

## Game cover artwork
Each game needs its own original high-resolution cover image / illustration, consistent lighting and typography, designed for mobile cards and desktop tiles. Use distinct compositions, not one repeated stock image. Covers should be authored as separate assets and optimized for fast loading.

## Accessibility and performance
- High contrast for card values, board coordinates, turn indicators and status.
- Touch targets suitable for phones.
- Avoid relying on color alone to communicate turn or legal moves.
- Reduced-motion support, keyboard navigation where appropriate, and graceful fallback when effects are unavailable.
- Lazy-load cover art and avoid heavy 3D rendering on low-end devices.

## Acceptance checklist
- Looks like a premium 2026 mobile game lounge, not a retro arcade.
- Each game has recognizable, distinctive art direction.
- The active board/table is large and readable on Android phones.
- Chat remains available and standby/resume is obvious.
- Motion is smooth but restrained; reduced-motion mode works.
- No fake 3D effects that reduce clarity or game responsiveness.
