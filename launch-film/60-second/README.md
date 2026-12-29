# Upwrite | 60-second launch film

This edition builds on the V3.1 logo opening and the approved story. The subject, interfaces, emerald and ivory palette, typography, tagline, and destination carry through from V3.1. The edit runs exactly 60 seconds at 1920 × 1080 and 60 frames per second.

| Range | Editorial action |
| --- | --- |
| 0.00–5.33 | Brand entrance, saved pages and the opening question |
| 5.33–10.40 | One article settles into focus and opens into the reader |
| 10.40–19.73 | Select and highlight the passage, then write the note |
| 19.73–33.60 | Connect two sources and reveal the insight. The parallel excerpts remain visible long enough to compare. |
| 33.60–40.53 | Pause on the question, turn the card and confirm the response |
| 40.53–53.33 | Enter the light editor, publish the article and see it on the portfolio |
| 53.33–60.00 | Resolve to the Upwrite lockup and hold the CTA and destination |

The edit curve retimes individual story beats and interpolates continuously between them. The animation is redrawn from source at each output frame. Purposeful stillness around the insight and question gives way to shorter actions such as button presses and scrolling. The closer reader framing, typographic prompts, source comparison and portfolio emphasis use the established palette and typefaces. The excerpts beneath the Synthesis result are editorial artwork based on the story’s two sources.

The arrangement retains the original 112.5 BPM and its electronic palette. It adds space at the flashcard and Synthesis reveals and resolves with the established three-tone brand signature. The interaction cues are generated from the existing sound design with their events individually placed on the revised picture clock. Instrument envelopes run in real time. The mix, music and interaction WAVs are aligned 48 kHz stereo, 24-bit PCM. The cue sheet records positions in seconds, frames and samples.

## Rebuild and verify

Run these commands from the workspace root. The edition uses the existing Canvas project and FFmpeg build. With a standalone source extraction, install the dependencies in `launch-film` and use a machine with Georgia installed.

```powershell
node launch-film/60-second/render.cjs proof
node launch-film/60-second/render.cjs
node launch-film/60-second/check.cjs
```

`render.cjs sound` regenerates the aligned stems. `render.cjs finish` remuxes the existing video segments after a sound-only revision. The output directory is `output/Launch-60s`. Temporary segments and previews are in `tmp/launch-60s`.

The verification checks duration, frame count, every presentation timestamp, full decoding, black intervals, audio peak, cue placement and stem summing. The visual review uses encoded film frames, including consecutive samples around the major transitions. The product footage is the existing styled demonstration. Live workflows and physical-speaker playback were outside the review.
