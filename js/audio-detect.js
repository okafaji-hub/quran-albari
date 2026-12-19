// Detection of Basmalah & Isti'adha silence boundary in Ayah 1
async function getAyahStartOffset(audioUrl, surahNum, ayahNum) {
  // Only Ayah 1 in Surahs other than Al-Fatihah (1) and At-Tawbah (9) contains introductory Basmalah
  if (surahNum === 1 || surahNum === 9 || ayahNum !== 1) {
    return 0;
  }

  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return 0;
    const actx = new AudioContextClass();
    const res = await fetch(audioUrl);
    const ab = await res.arrayBuffer();
    const audioBuf = await actx.decodeAudioData(ab);
    const data = audioBuf.getChannelData(0);
    const sampleRate = audioBuf.sampleRate;

    // Look for silent gap (> 0.25s below threshold) in the first 70% of the audio
    const windowSize = Math.floor(sampleRate * 0.05); // 50ms window
    const minSilenceSamples = Math.floor(sampleRate * 0.3); // 300ms silence
    const maxSearchSamples = Math.floor(data.length * 0.85);

    let silenceStart = -1;
    let bestCutoffSample = 0;

    // Minimum 2 seconds in before expecting Basmalah to end
    const minStartSample = Math.floor(sampleRate * 2.0);

    for (let i = minStartSample; i < maxSearchSamples; i += windowSize) {
      // Calculate RMS energy in this 50ms window
      let sum = 0;
      for (let j = 0; j < windowSize && (i + j) < maxSearchSamples; j++) {
        sum += data[i + j] * data[i + j];
      }
      const rms = Math.sqrt(sum / windowSize);

      if (rms < 0.015) { // silence threshold
        if (silenceStart === -1) silenceStart = i;
      } else {
        if (silenceStart !== -1) {
          const silenceDuration = i - silenceStart;
          if (silenceDuration >= minSilenceSamples) {
            // Found clean pause! The verse starts right when sound resumes after silence
            bestCutoffSample = i;
            break;
          }
          silenceStart = -1;
        }
      }
    }

    if (bestCutoffSample > 0) {
      const offsetSeconds = bestCutoffSample / sampleRate;
      console.log(`[AudioRepeater] Detected Basmalah end at ${offsetSeconds.toFixed(2)}s for Surah ${surahNum}:1`);
      return offsetSeconds;
    }
  } catch (e) {
    console.warn("Could not calculate Basmalah offset:", e);
  }

  // Fallback defaults if audio context decoding fails:
  return 5.2; // typical Basmalah length
}
