// A video for the web: what travels in a share preview instead of the imported file, which stays as it is. No sound: every video plays muted.
// Loaded only when a share has a video (mediabunny; the browser's own encoder does the work).
import { BlobSource, BufferTarget, Conversion, Input, MATROSKA, MP4, Mp4OutputFormat, Output, QTFF, Quality, WEBM, WebMOutputFormat, canEncodeVideo } from 'mediabunny';
import { registerProresDecoder } from '@mediabunny/prores';

registerProresDecoder(); // no browser reads ProRes this way by itself

const PIXELS = 1920 * 1080, SIDE = 3840; // as many pixels as Full HD, in the video's own shape: a very wide one stays sharp
const STUCK = 60_000; // an encoder that hangs must not hold up the share
const quality = new Quality(0.5); // compared side by side with 0.35 (leaves go soft) and 0.65 (no visible gain, 45% bigger)

export function webSize(w: number, h: number) {
  const k = Math.min(1, Math.sqrt(PIXELS / (w * h)), SIDE / Math.max(w, h)), even = (v: number) => Math.max(2, Math.round((v * k) / 2) * 2);
  return { width: even(w), height: even(h) };
}

// VP9 first: a fifth smaller than H.264 at the same picture, and it plays in every browser new enough for the client page.
// null: this browser can't read or write it, or it was small already, so the file itself has to do.
export async function smallVideo(file: Blob, onProgress: (at: number) => void): Promise<Blob | null> {
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM, MATROSKA] });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return null;
    const size = webSize(await track.getDisplayWidth(), await track.getDisplayHeight()), clear = await track.canBeTransparent();
    for (const codec of clear ? ['vp9'] as const : ['vp9', 'avc'] as const) {
      if (!(await canEncodeVideo(codec, { ...size, quality }))) continue;
      const target = new BufferTarget(), output = new Output({ format: codec === 'vp9' ? new WebMOutputFormat() : new Mp4OutputFormat(), target });
      let timer = 0;
      try {
        const work = await Conversion.init({ input, output, tracks: 'primary', tags: {}, audio: { discard: true }, showWarnings: false, video: { ...size, fit: 'fill', codec, quality, alpha: clear ? 'keep' : 'discard', forceTranscode: true, allowTransformationMetadata: false } });
        if (!work.isValid) continue;
        const wait = () => { clearTimeout(timer); timer = window.setTimeout(() => void work.cancel(), STUCK); };
        work.onProgress = (at) => { wait(); onProgress(at); };
        wait(); await work.execute();
      } catch (e) { console.warn(`Video for the web (${codec})`, e); continue; } finally { clearTimeout(timer); }
      const made = target.buffer!;
      return made.byteLength < file.size ? new Blob([made], { type: codec === 'vp9' ? 'video/webm' : 'video/mp4' }) : null;
    }
    return null;
  } finally { input.dispose(); }
}
