const express = require('express');
const multer = require('multer');
const fs = require('fs');
const WavDecoder = require('wav-decoder');
const Meyda = require('meyda');
const path = require('path');

const app = express();
const upload = multer({ dest: 'uploads/' });
const PORT = 3000;

// Serve static files from the 'public' folder
app.use(express.static('public'));
app.get('/', (req, res) => {
	res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// --- 1. ADVANCED CHORD DATABASE ---
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Intervals (semitones from root)
const CHORD_DEFINITIONS = {
	'Maj':   [0, 4, 7],        // Major
	'Min':   [0, 3, 7],        // Minor
	'Dim':   [0, 3, 6],        // Diminished (Important for passing chords)
	'Aug':   [0, 4, 8],        // Augmented
	'Sus4':  [0, 5, 7],        // Suspended
	'Dom7':  [0, 4, 7, 10],    // Dominant 7th (Blues/Jazz)
	'Min7':  [0, 3, 7, 10],    // Minor 7th
	'Maj7':  [0, 4, 7, 11]     // Major 7th
};

const TEMPLATES = {};

// Generate normalized vectors for all chord types
NOTES.forEach((rootName, rootIndex) => {
	for (const [type, intervals] of Object.entries(CHORD_DEFINITIONS)) {
		const vector = new Array(12).fill(0);

		intervals.forEach(interval => {
			const noteIndex = (rootIndex + interval) % 12;
			vector[noteIndex] = 1;
		});

		// Normalize: Divide by sqrt of number of notes to treat 3-note and 4-note chords equally
		const magnitude = Math.sqrt(intervals.length);
		const normalizedVector = vector.map(val => val / magnitude);

		TEMPLATES[`${rootName} ${type}`] = normalizedVector;
	}
});

// --- 2. CHORD IDENTIFICATION LOGIC ---
function identifyChord(chromaInput) {
	// Normalize input chroma
	let inputMagnitude = Math.sqrt(chromaInput.reduce((sum, val) => sum + (val * val), 0));
	if (inputMagnitude === 0) inputMagnitude = 1;

	const normalizedInput = chromaInput.map(val => val / inputMagnitude);

	let maxScore = -Infinity;
	let bestChord = 'N/A';

	for (const [chordLabel, template] of Object.entries(TEMPLATES)) {
		// Dot Product (Similarity Score)
		let score = 0;
		for (let i = 0; i < 12; i++) {
			score += normalizedInput[i] * template[i];
		}

		if (score > maxScore) {
			maxScore = score;
			bestChord = chordLabel;
		}
	}

	// Noise gate: If confidence is too low, return nothing
	if (maxScore < 0.65) return null;

	return bestChord;
}

// --- 3. API ROUTE ---
app.post('/analyze', upload.single('file'), (req, res) => {
	if (!req.file) return res.status(400).json({ error: "No file uploaded" });

	const filePath = req.file.path;
	const buffer = fs.readFileSync(filePath);

	WavDecoder.decode(buffer).then(function(audioData) {
		const sampleRate = audioData.sampleRate;
		const channelData = audioData.channelData[0]; // Use Left Channel

		// Large buffer size for better frequency resolution (Bass detection)
		const bufferSize = 16384;
		const results = [];

		let lastChord = null;
		let lastChordTime = 0;

		Meyda.bufferSize = bufferSize;

		for (let i = 0; i < channelData.length; i += bufferSize) {
			if (i + bufferSize > channelData.length) break;

			const chunk = channelData.slice(i, i + bufferSize);
			const features = Meyda.extract(['chroma'], chunk);

			if (features && features.chroma) {
				const currentChord = identifyChord(features.chroma);
				const currentTime = i / sampleRate;

				// Filter: Only record if chord changed AND it lasted > 0.25s
				// 0.25s is short enough to catch fast passing chords
				if (currentChord && currentChord !== lastChord && (currentTime - lastChordTime > 0.25)) {

					const mins = Math.floor(currentTime / 60);
					const secs = Math.floor(currentTime % 60);
					const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

					results.push({ time: timeStr, chord: currentChord });

					lastChord = currentChord;
					lastChordTime = currentTime;
				}
			}
		}

		// Cleanup temp file
		fs.unlinkSync(filePath);
		res.json({ results: results });

	}).catch(function(error) {
		if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
		res.status(500).json({ error: "Error decoding WAV: " + error.message });
	});
});

app.listen(PORT, () => {
	console.log(`Server running on http://localhost:${PORT}`);
});