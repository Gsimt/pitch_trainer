'use strict';
// YIN: compare equal-length windows, normalise by the running mean and
// interpolate the first reliable minimum. Downsample to keep mobile CPU use low.
function createDetector(rate, frameSize) {
  const stride = Math.max(1, Math.floor(rate / 11025));
  const fs = rate / stride;
  const x = new Float32Array(Math.floor(frameSize / stride));
  const maxLag = Math.ceil(fs / 59);
  const d = new Float32Array(maxLag + 2);
  const length = Math.min(x.length - d.length, Math.ceil(fs * .04));
  if (length < maxLag) throw new Error('Audio buffer too small');
  return function detect(frame) {
    let energy = 0;
    for (let i = 0; i < x.length; i++) {
      let sum = 0;
      for (let j = 0; j < stride; j++) sum += frame[i * stride + j];
      x[i] = sum / stride;
      energy += x[i] * x[i];
    }
    if (energy / x.length < .000009) return null;
    const start = x.length - length - maxLag - 1;
    let running = 0;
    for (let lag = 1; lag < d.length; lag++) {
      let sum = 0;
      for (let i = start; i < start + length; i++) {
        const delta = x[i] - x[i + lag];
        sum += delta * delta;
      }
      running += sum;
      d[lag] = running > 0 ? sum * lag / running : 1;
      const k = lag - 1;
      if (k < Math.floor(fs / 1100) || d[k] > .16 || d[k] > d[k-1] || d[k] >= d[lag]) continue;
      // Undo the normalisation locally for a less biased parabolic fit.
      const a = d[k-1] * (1 - d[k] / k) / (k-1);
      const b = d[k] / k;
      const c = d[lag] / (lag - d[lag]);
      const offset = (a-c) / (2 * (a+c-2*b));
      const hz = fs / (k + (Math.abs(offset) <= .5 ? offset : 0));
      return hz >= 60 && hz <= 1100 ? hz : null;
    }
    return null;
  };
}
function midi(hz) { return 69 + 12 * Math.log2(hz / 440); }
function frequency(n) { return 440 * 2 ** ((n - 69) / 12); }
function grade(errors) {
  const mean = errors.reduce((sum, n) => sum + Math.abs(n), 0) / errors.length;
  return {mean: Math.round(mean), score: Math.max(0, Math.round(100 - mean))};
}
if (typeof module !== 'undefined') module.exports = {createDetector, midi, frequency, grade};
