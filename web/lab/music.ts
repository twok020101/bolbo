/** A quiet two-note drone that loops, made in code so that the test needs no file. Call it inside a tap. */
export function playMusic(): () => void {
  const context = new AudioContext();
  const secs = 4;
  const loop = context.createBuffer(1, secs * context.sampleRate, context.sampleRate);
  const samples = loop.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const t = i / context.sampleRate;
    // Whole numbers of waves in 4 s, so the loop has no click.
    const swell = 0.6 - 0.4 * Math.cos((2 * Math.PI * t) / 2);
    samples[i] = 0.05 * swell * (Math.sin(2 * Math.PI * 196 * t) + Math.sin(2 * Math.PI * 294 * t));
  }
  const player = new AudioBufferSourceNode(context, { buffer: loop, loop: true });
  player.connect(context.destination);
  player.start();
  return () => {
    context.close();
  };
}
