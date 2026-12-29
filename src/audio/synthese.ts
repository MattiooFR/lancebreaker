/** Ce qui se calcule mieux qu'il ne s'enregistre : réverbérations, cœur, coup sourd, acouphène. */

function hasard(graine: number) { let s = graine >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1 }

/** Champ ouvert bordé de tribunes en bois : peu de premières réflexions, espacées, puis une queue sombre et basse. */
export function reverbChamp(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * 2.4), b = ctx.createBuffer(2, n, sr)
  const echos = [[0.031, 0.32], [0.058, 0.4], [0.083, 0.22], [0.127, 0.3], [0.171, 0.16], [0.236, 0.13], [0.34, 0.07]]
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), r = hasard(c ? 91 : 17)
    let bas = 0, bas2 = 0
    for (let i = 0; i < n; i++) {
      const t = i / sr, k = 0.35 * Math.exp(-t * 1.6) + 0.02
      bas += (r() - bas) * k; bas2 += (bas - bas2) * k
      const montee = Math.min(1, Math.max(0, (t - 0.02) / 0.12))
      d[i] = bas2 * montee * Math.exp(-t * 3.1) * 0.5
    }
    for (const [t0, g] of echos) {
      const o = Math.floor((t0 + (c ? 0.0043 : 0) * (1 + t0 * 4)) * sr), l = Math.floor(sr * 0.006)
      let q = 0
      for (let i = 0; i < l && o + i < n; i++) { q += (r() - q) * 0.45; d[o + i] += q * g * Math.exp(-i / (l * 0.3)) }
    }
  }
  return b
}

/** L'intérieur du heaume : une cavité d'acier de trente centimètres, quelques modes brefs. */
export function reverbCasque(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * 0.09), b = ctx.createBuffer(2, n, sr)
  const modes = [[287, 60, 0.5], [463, 75, 0.42], [742, 90, 0.34], [1184, 120, 0.3], [1730, 160, 0.2], [2610, 210, 0.13], [3890, 280, 0.07]]
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), r = hasard(c ? 5 : 3)
    for (let i = 0; i < n; i++) {
      const t = i / sr
      let x = 0
      for (const [f, a, g] of modes) x += Math.sin(2 * Math.PI * f * (1 + c * 0.013) * t) * Math.exp(-a * t) * g
      d[i] = (x * 0.09 + r() * 0.12 * Math.exp(-t * 170)) * Math.min(1, t * 2500)
    }
  }
  return b
}

/** Un battement : deux coups de peau et de muscle, sans clic. */
export function battement(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * 0.55), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), r = hasard(29)
  const coup = (t0: number, f: number, g: number) => {
    let ph = 0, q = 0
    for (let i = Math.floor(t0 * sr); i < n; i++) {
      const t = i / sr - t0, e = Math.min(1, t / 0.006) * Math.exp(-t * 26)
      ph += (2 * Math.PI * (f * (0.72 + 0.6 * Math.exp(-t * 40)))) / sr
      q += (r() - q) * 0.018
      d[i] += (Math.sin(ph) + 0.35 * Math.sin(ph * 2.02) * Math.exp(-t * 30) + q * 2.4) * e * g
    }
  }
  coup(0.004, 58, 0.8); coup(0.2, 71, 0.5)
  for (let i = 0; i < 480; i++) d[n - 1 - i] *= i / 480
  return b
}

/** Le coup reçu dans le corps : une chute de 95 à 34 Hz, avec un peu de matière pour exister sur un petit haut-parleur. */
export function coupSourd(ctx: BaseAudioContext, f0 = 95, f1 = 34, duree = 0.9): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * duree), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), r = hasard(7)
  let ph = 0, q = 0, q2 = 0
  for (let i = 0; i < n; i++) {
    const t = i / sr, f = f1 + (f0 - f1) * Math.exp(-t * 18)
    ph += (2 * Math.PI * f) / sr
    q += (r() - q) * 0.06; q2 += (q - q2) * 0.06
    const e = Math.min(1, t / 0.0015) * Math.exp((-t * 5.2) / duree) * Math.min(1, (duree - t) / 0.08)
    d[i] = Math.tanh((Math.sin(ph) * 1.25 + q2 * 7 * Math.exp(-t * 22)) * e) * 0.9
  }
  return b
}
