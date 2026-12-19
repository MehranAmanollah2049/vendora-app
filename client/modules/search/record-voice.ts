const CHECK_MS = 100;
/** This quiet after speaking means the person is done. */
const PAUSE_MS = 1200;
const NOTHING_MS = 6000;
const LONGEST_MS = 10_000;
// shortcut: a fixed loudness, so in a noisy place it listens the whole 10
// seconds; measure the room first if that bothers people.
const SPEECH_LEVEL = 0.015;

export const canRecord = () =>
  typeof MediaRecorder !== "undefined" &&
  typeof AudioContext !== "undefined" &&
  navigator.mediaDevices !== undefined;

/** Records until the person stops talking: `onDone` gets the sound, or `null`
 * if nothing was said. Returns how to drop it. */
export function recordVoice(
  onDone: (sound: Blob | null) => void,
  onBlocked: () => void,
): () => void {
  // Made inside the tap: Safari keeps a later one silent.
  const context = new AudioContext();
  let timer: ReturnType<typeof setInterval>;
  let stream: MediaStream | undefined;
  let over = false;
  const end = () => {
    over = true;
    clearInterval(timer);
    stream?.getTracks().forEach((track) => track.stop());
    if (context.state !== "closed") void context.close();
  };

  const record = (opened: MediaStream) => {
    stream = opened;
    if (over) return end();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(opened).connect(analyser);
    const wave = new Float32Array(analyser.fftSize);
    const recorder = new MediaRecorder(opened);
    const start = performance.now();
    let spoke = 0;
    recorder.ondataavailable = ({ data }) => {
      if (over) return;
      end();
      onDone(spoke ? data : null);
    };
    recorder.start();
    timer = setInterval(() => {
      const now = performance.now();
      analyser.getFloatTimeDomainData(wave);
      const power = wave.reduce((sum, v) => sum + v * v, 0) / wave.length;
      if (Math.sqrt(power) > SPEECH_LEVEL) spoke = now;
      const done = spoke
        ? now - spoke > PAUSE_MS || now - start > LONGEST_MS
        : now - start > NOTHING_MS;
      if (!done) return;
      clearInterval(timer);
      // Hands over everything in one `dataavailable`.
      recorder.stop();
    }, CHECK_MS);
  };
  navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then(record)
    .catch(() => {
      if (over) return;
      end();
      onBlocked();
    });
  return end;
}
