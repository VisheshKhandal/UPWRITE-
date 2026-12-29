# Upwrite V3.1 | Opening refinement

V3.1 opens in the existing emerald environment. Soft light reveals the supplied Upwrite mark through an angled mask. As the mark moves into alignment, the Georgia wordmark reveals beside it. The complete lockup holds briefly. Light opens onto the saved pages as the lockup recedes, and “You save so much.” rises into V3's original type position. The second line keeps its approved timing relative to the V3 soundtrack.

## Opening timeline

| V3.1 position | Action |
| --- | --- |
| 0.00–0.22 s | Deep emerald light and a quiet C-sharp tonal entrance. |
| 0.22–0.65 s | The genuine Upwrite mark emerges through an angled mask edged with soft light. |
| 0.65–1.07 s | The wordmark resolves into alignment. |
| 1.07–1.52 s | V3's original downbeat arrives under the settled lockup. |
| 1.52–2.33 s | The brand recedes as the saved cards enter from the edges. The primary statement reveals from 1.65 s and reaches its original framing by 2.08 s. The existing question starts at about 2.27 s. |
| 2.33 s | The opening matches the V3 composition and hands off to the approved renderer at V3 frame 76. |
| 3.0667 s | First protected frame in the MP4. V3 frame 120 becomes V3.1 frame 184, at an existing H.264 keyframe. |

The two-beat pickup adds 64 frames and 51,200 stereo sample frames at 48 kHz. The final runtime is 37⅓ seconds. Every later scene has the same duration, composition and timing relative to the score as in V3.

## Audio and preservation

The introduction uses V3's 112.5 BPM grid and its existing synthesizer rack. A low C-sharp pulse and three short tones follow the illumination, mark and wordmark. The tones release before V3's original downbeat. The MP4 retains all original AAC packets, including encoder priming, and plays the entire audible V3 mix at the same 1.0667-second offset as the approved picture. The opening pickup is the only newly encoded audio.

H.264, 1920 × 1080, 60 fps, BT.709, 4:2:0, AAC-LC stereo at 48 kHz and fast-start MP4 match the approved delivery format. The initial 184 video frames are encoded for the new opening. The rest of the video is stream copied from V3. The approved product demos, transitions, final lockup, CTA and URL are verified through decoded pixel comparison. The approved V3 source, MP4 and other assets are retained in the workspace.

## Files and build

The five CommonJS files and this README are the only new source files, all under `launch-film/v3.1`. The source ZIP includes the existing Canvas runtime for reproducibility without changing it.

| File | Purpose |
| --- | --- |
| `opening.cjs` | Isolated frame-driven intro, artwork reveal and handoff |
| `timeline.cjs` | Beat, frame and sample boundaries |
| `audio.cjs` | Opening pickup and AAC splice |
| `render.cjs` | Proof, render and mux |
| `check.cjs` | Technical and preservation verification |

Run the following from the workspace with the approved `output/Launch-V3/Upwrite-V3.mp4` and `Upwrite-V3-Source.zip` in place. The original Node runtime can be reused. For a standalone source extraction, run `npm install` from `launch-film` and use the existing Georgia font requirement.

```powershell
node launch-film/v3.1/render.cjs proof
node launch-film/v3.1/render.cjs
node launch-film/v3.1/check.cjs
```

`render.cjs finish` remuxes an already rendered opening after audio-only adjustments. Intermediate files go into `tmp/launch-v3.1`. The new MP4 goes into `output/Launch-V3.1`. The quality report records decoded frame and sample comparisons, timestamp verification and the V3 baseline hashes.
