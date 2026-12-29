# Upwrite V3 • Knowledge worth keeping.

A saved article becomes a question for Sam. The second source contains the phrase “where you get stuck.” Those words stay on screen as the rest of the sentence changes. The reader then tests the idea, describes an actual pause in their explanation and publishes that memory.

## Delivery

- **Upwrite-V3.mp4** is the 1920 × 1080, 60 fps H.264 High web export with 320 kb/s stereo AAC.
- **Upwrite-V3-Master.mov** is the native-resolution editing master, ProRes 422 HQ with 24-bit stereo PCM. The graphics begin as 8-bit RGBA and are encoded into the 10-bit 4:2:2 master. No 4K enlargement was made.
- **Music.wav**, **Interactions.wav** and **Mix.wav** are 48 kHz 24-bit stereo files starting at frame zero. The first two contain the same gain adjustments as the mix. Align at zero with unity faders and no processing to reproduce the mix.
- **Effects** holds 23 isolated stereo WAV cues, each normalized to a peak of approximately −6 dBFS for reuse. Use **Cue-sheet.csv** for their start positions. Its sample column is exact and the video frame is rounded to the nearest frame. Use Interactions.wav to preserve the film’s levels.
- **Upwrite-V3-Endframe.png** is the full-size final image. **QA.json** records measurements from the encoded files.

## Scene timing

The film runs for 68 beats at 112.5 BPM. Each beat spans 32 frames and 25,600 samples per channel. The labels below describe editorial beats. Moving objects cross the boundaries.

| Time in seconds | Frames, inclusive | Scene and cue |
| --- | --- | --- |
| 0–3.20 | 0–191 | Scattered saved articles and deferred notes surround the two opening questions. Short panned attacks set the pulse from the first beat. |
| 3.20–5.33 | 192–319 | One saved article stays in front of the stack. The Upwrite mark and product promise emerge beside it. |
| 5.33–11.20 | 320–671 | The article expands into the reader. A measured selection, two contextual actions and a short private note accompany the camera move. |
| 11.20–19.20 | 672–1151 | The notebook becomes source material. A second passage supplies the words that complete the insight. The harmony opens on beat 31, followed by the references. |
| 19.20–23.47 | 1152–1407 | The insight contracts into the deck. A two-sided turn reveals the answer. Good advances the practice indicator. |
| 23.47–30.93 | 1408–1855 | A warm paper edge opens into the editor. The last sentence takes about one second. Two notes confirm publication, then the title moves into Recent public work. |
| 30.93–36.27 | 1856–2175 | The row contracts into the Upwrite mark. A three-note sound resolves the opening figure. The complete CTA and address hold for the last 3.2 seconds. |

## Creative and technical changes

The earlier film used the same diagonal corner artwork, centered heading and lower panel across several scenes. Its source diagram, long review hold and slow edit left much of the motion disconnected from the score.

V3 retains the Canvas and FFmpeg pipeline, the article, the question about Sam and the existing interface treatments. The opening fan, reader close-up, offset source panels, full-frame editorial insight, asymmetric practice deck and warm writing environment use different framing. The end card keeps its lighting still for legibility.

- **timeline.cjs**, **film.cjs** and **motion.cjs** coordinate frame numbers, cue positions, layered camera tracks, masked type, measured highlight strokes, pointer arcs and damped settling. **environment.cjs** precomputes grain and light fields and changes the direction and depth of light through the edit.
- **reading.cjs** carries the saved article into the reader and preserves the passage and note into Synthesis. **synthesis.cjs** moves a phrase from source text into a larger editorial sentence. The source references remain attached to the insight.
- **recall.cjs** projects two separate face textures around a horizontal hinge, with a moving contact shadow, edge thickness and separate upright reverse. **publish.cjs** keeps the article title on its surface as the page becomes a portfolio row and later the logo.
- **studio.cjs**, **score.cjs**, **effects.cjs** and **sound.cjs** implement the original electronic score and effects. Filtered synth chords, modulated plucks, syncopated bass and programmed percussion share the picture clock. The score leaves room before the insight and the turn, then reduces to a short motif beneath the brand. The previous soundtrack contributes no audio. No external tracks, samples or voices are used.

## Rebuild

Extract the source ZIP and run these commands inside **launch-film**. The project uses Node 22, the Windows x64 FFmpeg and FFprobe packages, Inter via Fontsource, Lucide React and locally installed Georgia regular and italic. A licensed copy of Georgia must be present on the rendering machine. FFmpeg and FFprobe can also be set with the FFMPEG and FFPROBE environment variables. Use an FFmpeg build with prores_aw, libx264, AAC, ebur128 and write_colr.

```powershell
npm install
npm run v3:proof
npm run v3
npm run v3:check
```

The existing workspace can reuse the original runtime and client installs. The V3 outputs are under **output/Launch-V3** next to the source folder. Intermediates and proof sheets go into **tmp/launch-v3**. Allow about 6 GB of free workspace. The older render command and files remain available separately.

| Command from launch-film | Result |
| --- | --- |
| `node v3/film.cjs 14.5 29.75 39.4 65` | Proofs at beat positions. Including 65 also writes the final PNG. |
| `node v3/render.cjs picture` | Three independent native ProRes segments. |
| `node v3/render.cjs sound` | Full mix, aligned stems and cue sheet. |
| `node v3/library.cjs` | Isolated, gain-normalized WAVs. |
| `node v3/render.cjs finish` | Join segments and audio and encode the MP4. |
| `node v3/check.cjs` | Verify file characteristics, timestamps, decoded frames, black intervals, audio peaks, stem sum and effects. |
| `node v3/playback.cjs` | Real-time headless decode, consecutive frame differences, one visual sample per beat and 16 frame-by-frame transition strips. |

## Final checks

Both files decoded successfully with 2,176 video frames, exact presentation times on the 60 fps grid and BT.709 color tags. Neither showed a detected black interval. Each measured −15.5 LUFS integrated and −1.8 dBTP true peak. The 23 individual effects were verified as nonempty 48 kHz 24-bit WAVs. The aligned stereo stems recombine to within one 24-bit quantization step of the mix.

The review led to a second positioning pass on the opening type, a revised hinge projection, more clearance for the publishing confirmation and quieter page movement. The final master uses explicit segment durations to prevent fractional timestamp drift at the joins.

## Authenticity and review scope

The final destination is [upwrite-eta.vercel.app](https://upwrite-eta.vercel.app/), the deployment verified against the repository and logo in the prior edition. The CTA makes no pricing claim. The mark is the supplied Upwrite artwork. Inter and Lucide notices are included with the source.

Product scenes are staged from the existing ReaderNotebook, ArticleDetailPage, Synthesis source selection and AI draft, FlashcardDeck, ArticleEditor, ArticlePublishBar and KnowledgePortfolioSection implementations. The copy is illustrative. Source attachment and draft setup are abbreviated. The phrase transformation and transition into practice are cinematic edits. They do not promise automatic generation of a flashcard from a synthesis. Good refers to practice advancement. The portfolio assumes public display is enabled. No live account, AI or publication requests were made.

Review used a 1× headless decode, reduced-size frames, consecutive transition strips and a listening pass through the encoded audio in mono. The master and MP4 are checked independently. Physical devices, a live ad placement and YouTube recompression were outside this review.
