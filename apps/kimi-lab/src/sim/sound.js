// Kimi Lab: shared acoustics. Third-octave bands, A-weighting (IEC 61672), air absorption (ISO 9613-1).
export const bands = [25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000];
export function aWeight(f) { const q = f * f; return 20 * Math.log10(12194 ** 2 * q * q / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2))) + 2; }
/** dB per metre in air at tempC and relative humidity (%), sea level. */
export function absorption(f, tempC = 10, rh = 70) {
  const T = tempC + 273.15, t = T / 293.15, h = rh * 10 ** (-6.8346 * (273.16 / T) ** 1.261 + 4.6151), o = 24 + 4.04e4 * h * (0.02 + h) / (0.391 + h), n = t ** -0.5 * (9 + 280 * h * Math.exp(-4.17 * (t ** (-1 / 3) - 1)));
  return 8.686 * f * f * (1.84e-11 * Math.sqrt(t) + t ** -2.5 * (0.01275 * Math.exp(-2239.1 / T) / (o + f * f / o) + 0.1068 * Math.exp(-3352 / T) / (n + f * f / n)));
}
export const sumDB = (l) => 10 * Math.log10(l.reduce((s, v) => s + 10 ** (v / 10), 0));
/** How a level sounds to a person, in words. */
export const likeDB = (d) => d < 20 ? "you would not hear it outdoors" : d < 30 ? "a whisper across a quiet room" : d < 40 ? "a quiet library" : d < 50 ? "a fridge humming nearby" : d < 60 ? "a normal conversation" : d < 70 ? "a dishwasher beside you" : d < 80 ? "a vacuum cleaner" : d < 90 ? "a busy road at the kerb" : d < 100 ? "a motorbike passing" : "loud enough to harm hearing";
