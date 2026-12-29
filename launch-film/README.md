# Upwrite • Knowledge worth keeping.

**For V3, see [the V3 production notes](v3/README.md).** The 38-second version documented below is retained as the earlier edit. Run `npm run v3` for the new 36.27-second film.

The main film follows one sentence about teaching a friend. The reader asks whether they could teach Sam, connects two excerpts and tests their understanding. In the published article the abstract idea becomes a memory of the moment Sam asked why.

## Edit map

Times are in seconds at 60 frames per second. Ranges use an inclusive first frame and an exclusive end. The camera and UI overlap these editorial boundaries.

| Time | Frames | Action |
| --- | --- | --- |
| 0–4 | 0–239 | Saved pieces crowd the question and fold together. |
| 4–7 | 240–419 | Meet Upwrite. A page opens underneath the promise. |
| 7–13 | 420–779 | Push into the reader, select a sentence and save a private note. |
| 13–20 | 780–1199 | Connect two highlights, draft an insight and retain both references. |
| 20–25 | 1200–1499 | Reveal a practice answer and choose Good. |
| 25–33 | 1500–1979 | Write a first-person reflection, publish and pull back into Recent public work. |
| 33–38 | 1980–2279 | Logo, tagline, supporting line and destination. Full lockup from 34.68 to 38. |

The 15-second edit moves from introduction to reading, Synthesis, a review card, publishing and the brand. The 6-second bumper uses a selection, its connected insight and a long destination hold. Both sample the native scene functions and have separate scores.

## Reproduce the deliverables

Run in the `launch-film` directory. Node 22 x64 on Windows was used for delivery. Georgia regular and italic must be installed locally. Use a system with licensed copies of both fonts. The existing project resolves packages from `tmp/upwrite-ad/runtime` and `client` as fallbacks. When using the source ZIP separately, extract it to a new project directory and install dependencies first.

```powershell
npm install
npm run proof
npm run render
npm run shorts
npm run check
node playback.cjs film
```

The renderer looks for the Windows FFmpeg and FFprobe packages or executables on PATH. Set `FFMPEG` and `FFPROBE` to full binary paths to override. The encoder requires libx264 and AAC. Outputs go to `../output/Launch`. Working files, proof sheets and machine-readable QA results go to `../tmp/launch-review`. Regeneration replaces same-named outputs. The web app and its environment variables are unnecessary.

- Use `node render.cjs proof 9.55 13.06 19.8 25.2 37` to inspect individual moments on one sheet. Including 37 also writes a lossless end frame.
- Use `node render.cjs film mux` to rebuild sound and join existing segments after sound-only revisions. Rerender if timings or pictures change.
- Use `node review.cjs film` to check only the main export. Run `node playback.cjs cut` or `node playback.cjs bumper` for real-time headless passes of the shorter versions.

## Design and maintenance

The original YouTube spot used a single 30 fps Node Canvas file, cropped React captures, a fixed wordmark and a recurring right-hand demo. This edition keeps the Canvas and FFmpeg pipeline. Native text, paths, icons and the mark replace the old UI image crops. The original files remain intact.

- `timeline.cjs` holds the rate, delivery dimensions, destination, cue map and cut lists. Each short edit maps output duration to a source interval. Sound cues use the inverse mapping.
- `stage.cjs` holds palette, font loading, optical spacing, masked typography, shadow, camera and interaction helpers. The set in `world.cjs` uses deterministic paper layers, seeded grain and a separate camera.
- `opening.cjs`, `reader.cjs`, `synthesis.cjs`, `deck.cjs`, `writing.cjs` and `brand.cjs` contain the shots. The reader exports its exact passage and title for Synthesis. The insight and review share a surface. Projected scanlines rotate the front and back of the card. The editor opens with a curved paper mask, then the same title travels into the portfolio.
- `sound.cjs` synthesizes a stereo instrumental score, paper, taps and short musical confirmations at 48 kHz. It uses no samples, stock music, cloned voices or audio from the reference. The standalone WAV contains the full mix. There is no narration.
- `render.cjs` sends RGBA frames to independent FFmpeg encoders and joins the segments without video re-encoding. Delivery is H.264 CRF 14, 1920 × 1080, progressive 60 fps, BT.709, 4:2:0, square pixels, fast start and AAC stereo at 256 kb/s.
- `review.cjs` checks stream parameters, durations, all video packet timestamps, decoded frames, black intervals and audio levels. `playback.cjs` performs a real-time decode, compares consecutive frames and saves reduced-size sequences for visual review.

## Release checks

| Export | Frames | Integrated loudness | True peak |
| --- | ---: | ---: | ---: |
| Launch film | 2,280 | −14.8 LUFS | −3.8 dBTP |
| Cutdown | 900 | −14.8 LUFS | −5.1 dBTP |
| Bumper | 360 | −14.7 LUFS | −4.2 dBTP |

All three exports decoded without errors. Every presentation timestamp was checked against the 60 fps grid. No missing frame times or black intervals were detected. The review used 1× headless playback, half-second visual samples at 320 × 180, consecutive frame strips at twelve main-film transitions, and a separate listening pass on the main film. No physical phone or YouTube transcode was tested.

The revised edit moves the notebook clear of the quote, keeps the source label above the moving passage, uses a masked handoff into practice, and lowers the paper and click sounds beneath the score.

## Product and asset notes

The homepage listed by [the project repository](https://github.com/VisheshKhandal/UPWRITE-) was [upwrite-eta.vercel.app](https://upwrite-eta.vercel.app/). At production time the page returned HTTP 200 and the Upwrite description. The public logo matched the local PNG byte for byte. The `upwrite.app` fallback in the share code led to a different page. Recheck the deployment if the campaign moves.

The UI uses the dark and light palette from `client/src/styles/index.css`, the app’s Inter and Georgia families, and Lucide icons. The sole bundled artwork is `mark.png`, copied from `client/public/UPWRITE logo.png`. Inter is loaded via Fontsource under the SIL Open Font License. Lucide is loaded through the app’s ISC-licensed package. No Georgia files are redistributed.

These are staged product demonstrations with original sample text. The relevant frontend implementations are listed below.

| Scene | Reference under client/src | What is abbreviated |
| --- | --- | --- |
| Reading | pages/articles/ArticleDetailPage.tsx and components/article/ReaderNotebook.tsx | Passage actions, a second selection and private note entry are compressed. |
| Synthesis | features/synthesis/components/SelectedHighlightItem.tsx, SynthesisGenerationPanel.tsx, CitationReference.tsx and pages/synthesis/SynthesisWorkspacePage.tsx | Source attachment and generation settings are skipped. Lines between cards are editorial graphics. The sentence and citations illustrate a possible draft. |
| Review | components/article/FlashcardDeck.tsx | This is practice. Good advances the card. The cut into review connects ideas and makes no promise of automatic card creation or scheduling. |
| Writing | components/article/ArticleEditor.tsx and components/write/ArticlePublishBar.tsx | The draft is already in progress. Publishing is an illustrative action. |
| Profile | components/profile/KnowledgePortfolioSection.tsx | Recent public work assumes the author has enabled the portfolio. |

No live user content was read or posted. The actual backend, AI output and signed-in publishing workflow were not tested for this film. The native master is 1080p. There is no separate 4K upscale.
