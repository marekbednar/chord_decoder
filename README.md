# AI Chord Decoder

Turn WAV audio into a time‑stamped chord progression and preview each detected chord in the browser.

- Server: Node.js + Express
- Analysis: wav-decoder + Meyda (chroma) + simple chord‑template matching
- UI: Single‑page app (drag/drop + clickable chord preview via WebAudio)


## Features
- Upload a `.wav` file and get detected chords with timestamps.
- Supports core triads and 7th chords: Maj, Min, Dim, Aug, Sus4, Dom7, Min7, Maj7.
- Noise gating and minimum duration filter to reduce spurious detections.
- Click any detected chord to hear a synthesized preview in your browser.


## Quick start

Prerequisites:
- Node.js 18+ recommended
- npm 9+ recommended

Install dependencies:

```bash
npm install
```

Start the server:

```bash
npm start
```

Open the app:
- Visit http://localhost:3000
- Choose a `.wav` file
- Click “Analyze WAV File”
- Browse the results and click chords to preview


## Project structure
```
C:\Work\chord_decoder
├─ public\
│  └─ index.html        # Frontend UI (upload, results list, WebAudio chord preview)
├─ server.js            # Express server + WAV decode + chroma + chord ID
├─ package.json         # Dependencies and start script
├─ uploads\             # Temporary upload storage (auto‑cleaned)
└─ node_modules\
```


## How it works (high level)
1. The browser uploads your WAV file to the server via `/analyze`.
2. The server decodes PCM data using `wav-decoder` and computes chroma features with `Meyda` in large windows (`bufferSize = 16384`) to improve pitch resolution.
3. For each window, it compares the chroma vector against prebuilt chord templates (for all 12 roots × the supported types) using a normalized dot‑product similarity.
4. A noise/quality gate (`score >= 0.65`) and a minimum duration filter (≥ 0.25 s between logged changes) reduce false positives.
5. Results are returned as `{ time: "m:ss", chord: "Root Type" }` pairs and rendered in the UI. Clicking a chord synthesizes the chord via the WebAudio API.


## API

Endpoint:
- POST `/analyze`
- Form field: `file` (multipart/form-data) – the WAV file

Response (200 OK):
```json
{
  "results": [
    { "time": "0:02", "chord": "C Maj" },
    { "time": "0:05", "chord": "G Dom7" }
  ]
}
```

Possible errors:
- 400: `{ "error": "No file uploaded" }`
- 500: `{ "error": "Error decoding WAV: <details>" }`

cURL example:
```bash
curl -F "file=@path/to/example.wav" http://localhost:3000/analyze
```


## Configuration and internals
- Port: `3000` (see `server.js`)
- Upload temp dir: `uploads/` (managed by `multer`, files are removed after processing)
- Feature extraction: `Meyda.extract(['chroma'], chunk)` on the left channel
- Window size: `16384` samples (hop size = window size)
- Chord templates: see `CHORD_DEFINITIONS` in `server.js`
  - `Maj`, `Min`, `Dim`, `Aug`, `Sus4`, `Dom7`, `Min7`, `Maj7`
- Similarity: cosine‑like via normalized dot product
- Thresholding:
  - Confidence gate: `score >= 0.65`
  - Log only if chord changed and lasted at least `0.25s`


## Tips for best results
- Prefer clean, mono/stereo WAV at 44.1 kHz or 48 kHz.
- Minimize background noise; strong percussive content may reduce accuracy.
- Heavily polyphonic or complex jazz voicings beyond supported templates may be simplified.


## Troubleshooting
- “No file uploaded”: Ensure your form field is named `file`.
- 500 decoding error: Verify input is a valid WAV. Very large files can be memory‑intensive.
- Nothing detected or many `N/A`: The confidence gate may discard weak frames; try a louder/cleaner source or adjust thresholds in `server.js`.
- Port in use: Change `PORT` in `server.js` or free the port 3000.


## Development
- Edit chord types or thresholds in `server.js` (`CHORD_DEFINITIONS`, gating, window size).
- Tweak UI/preview behavior in `public/index.html` (look for the WebAudio section and the Analyze handler).
- Consider adding more chord types (6/9/11/13, sus2, add9) by extending `CHORD_DEFINITIONS` and templates.


## Security & privacy
- Uploaded files are stored temporarily in `uploads/` and deleted after processing.
- Do not expose this demo directly to the internet without hardening (rate limiting, size limits, validation).


## License
Specify your license here (e.g., MIT).