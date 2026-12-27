# Daily Rip anime card art style (1.44.0)

This is the one style for the anime card art redraw. Every redrawn card
picture must read as the same set as the 6 samples in
`before_after_anime_samples.jpg`.

## Look

- **Ink lines:** sharp, clean, dark navy outlines around the creature and the
  main background shapes. Lines are crisp, not soft or sketchy.
- **Shading:** cel shading with 2 or 3 clear tones per colour area. A light
  tone, a mid tone and a shadow tone. Soft gradients stay only inside the
  painted background.
- **Light:** dramatic light from the upper right. A warm rim light on the
  creature, a bright glow in the sky or background, and a gentle dark vignette
  at the corners so the creature pops forward.
- **Colour:** bold and saturated. Strong oranges, teals, golds and magentas,
  with high contrast between light and shadow. No muddy grey wash.
- **Faces:** big, expressive anime faces and eyes. Clear highlight in each eye,
  strong brows, a readable mood (brave, happy, fierce, sly).
- **Background:** painted anime scene with depth: layered silhouettes, clear
  foreground, middle ground and far light, plus anime sky or light effects.
- **Framing:** one creature, full body, centred and upright. No mirror or
  rotation. The creature fills the card the same way as the older cards.
- **Card frame:** keep the white rounded card frame with the thin grey outline
  exactly as it is now. Do not crop it off, recolour it or cover it.
- **No text:** no letters, logos, watermarks, signatures, UI or extra borders.

## Technical rules

- 256x256 progressive JPEG, one file per card form: base in `app/images/cards/`,
  Stage 2 in `app/images/evolved/`, Stage 3 in `app/images/evolved3/`, Ascended
  in `app/images/ascended/`. File names stay `<card id>.jpg`.
- File size stays near the 1.43.0 size for the same picture (within about 6%),
  so total picture size and load speed stay about the same.
- Card names, stats, tiers, moves and evolution links never change.
- Protected pictures are never touched: Queen band cards, Sushi the Loser,
  Boss Crown, Season Crown and the 1.34.0 Mire Jaguar repaint.

## How the pictures are made

- Sample cards: redrawn from the 1.43.0 picture in the anime style above with
  the image generator, then their Stage 2, Stage 3 and Ascended forms are
  rebuilt from the new base with the same evolution rules as the other cards.
- Bulk sets: the same anime style is applied to each 1.43.0 base picture by
  `tools/anime_restyle.py` (flat cel colour bands, ink edge lines, bold
  saturation, dramatic light and vignette, white frame kept), then the three
  evolved forms are rebuilt from the new base. This keeps all cards in one
  style and keeps the picture count, names and sizes the same.
- `tools/anime_restyle.py` takes `first last` card numbers plus optional
  `--samples`. Done sets are listed in `tools/anime_style_map.json`.
