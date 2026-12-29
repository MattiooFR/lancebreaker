/** Limiteur à anticipation (3 ms) : rien ne sort au-dessus du plafond, même quand dix bruits tombent ensemble. */
const CODE = `
class Limiteur extends AudioWorkletProcessor {
  constructor(o) {
    super()
    const N = this.N = Math.round(sampleRate * 0.003)
    this.c = o.processorOptions.plafond
    this.rel = 1 - Math.exp(-1 / (sampleRate * 0.09))
    this.dl = [new Float32Array(N), new Float32Array(N)]
    this.g = new Float32Array(N).fill(1); this.b = new Float32Array(N).fill(1)
    this.i = 0; this.r = 1; this.s = N; this.m = 1; this.mi = -1
  }
  process(e, s) {
    const E = e[0], S = s[0], N = this.N, c = this.c
    if (!E.length) { return true }
    const L = E[0], R = E[1] || E[0], n = L.length
    for (let k = 0; k < n; k++) {
      const p = Math.max(Math.abs(L[k]), Math.abs(R[k])), g = p > c ? c / p : 1, i = this.i
      this.g[i] = g
      if (g <= this.m) { this.m = g; this.mi = i }
      else if (this.mi === i) { let m = 2; for (let j = 0; j < N; j++) { const q = (i + 1 + j) % N; if (this.g[q] <= m) { m = this.g[q]; this.mi = q } } this.m = m }
      this.r = this.m < this.r ? this.m : this.r + (this.m - this.r) * this.rel
      this.s += this.r - this.b[i]; this.b[i] = this.r
      const a = Math.min(1, this.s / N), q = (i + 1) % N
      const l = this.dl[0], d = this.dl[1]
      l[i] = L[k]; d[i] = R[k]
      const x = l[q] * a, y = d[q] * a
      S[0][k] = x > c ? c : x < -c ? -c : x
      if (S[1]) S[1][k] = y > c ? c : y < -c ? -c : y
      this.i = q
    }
    if ((this.t = (this.t || 0) + 1) % 512 === 0) { let z = 0; for (let j = 0; j < N; j++) z += this.b[j]; this.s = z }
    return true
  }
}
registerProcessor('limiteur-brise-lance', Limiteur)`

export async function creerLimiteur(ctx: BaseAudioContext, plafond = 0.8): Promise<AudioNode> {
  try {
    const url = URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' }))
    await ctx.audioWorklet.addModule(url)
    URL.revokeObjectURL(url)
    return new AudioWorkletNode(ctx, 'limiteur-brise-lance', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { plafond } })
  } catch {
    // Navigateur sans worklet : écrêtage doux, plafond identique.
    const f = ctx.createWaveShaper(), n = 4097, c = new Float32Array(n)
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = plafond * Math.tanh(x / plafond) }
    f.curve = c
    return f
  }
}
