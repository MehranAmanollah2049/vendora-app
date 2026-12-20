const CHECK_MS = 80;
/** Keeps it far below the megabyte the server takes. */
const LONGEST_MS = 30_000;
const SPEECH_LEVEL = 0.01;
/** As loud as someone close to the microphone. */
const LOUD_LEVEL = 0.12;

export const canRecord = () =>
  typeof MediaRecorder !== "undefined" &&
  typeof AudioContext !== "undefined" &&
  navigator.mediaDevices !== undefined;

/** Tells how loud it is, over and over. Returns how to end it. */
function measure(
  context: AudioContext,
  stream: MediaStream,
  onLevel: (level: number) => void,
): () => void {
  const analyser = context.createAnalyser();
  context.createMediaStreamSource(stream).connect(analyser);
  const wave = new Float32Array(analyser.fftSize);
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(wave);
    const power = wave.reduce((sum, v) => sum + v * v, 0) / wave.length;
    onLevel(Math.sqrt(power));
  }, CHECK_MS);
  return () => clearInterval(timer);
}
/** 0–1, for the screen; quiet speech shows too. */
const shown = (level: number) => Math.sqrt(Math.min(1, level / LOUD_LEVEL));

/** How loud it is, from 0 to 1, while something else listens. Returns how to
 * end it. */
export function watchLevel(onLevel: (level: number) => void): () => void {
  const context = new AudioContext();
  let stream: MediaStream | undefined;
  let end: (() => void) | undefined;
  let over = false;
  const stop = () => {
    over = true;
    end?.();
    stream?.getTracks().forEach((track) => track.stop());
    if (context.state !== "closed") void context.close();
  };
  navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then((opened) => {
      stream = opened;
      if (over) return stop();
      end = measure(context, opened, (level) => onLevel(shown(level)));
    })
    // Only for show.
    .catch(stop);
  return stop;
}

/** Records until `finish`: `onStart` tells it has the microphone, `onSpeech`
 * that the person started talking, `onLevel` how loud it is (0 to 1), and `onDone` gets the sound, or `null` if
 * nothing was said. `abort` drops it. */
export function recordVoice({
  onStart,
  onSpeech,
  onLevel,
  onDone,
  onBlocked,
}: {
  onStart: () => void;
  onSpeech: () => void;
  onLevel: (level: number) => void;
  onDone: (sound: Blob | null) => void;
  onBlocked: () => void;
}): { finish: () => void; abort: () => void } {
  // Made inside the press: Safari keeps a later one silent.
  const context = new AudioContext();
  let stopMeasuring: (() => void) | undefined;
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  let over = false;
  const abort = () => {
    over = true;
    stopMeasuring?.();
    stream?.getTracks().forEach((track) => track.stop());
    if (context.state !== "closed") void context.close();
  };
  const finish = () => {
    stopMeasuring?.();
    // Hands over everything in one `dataavailable`.
    if (recorder?.state === "recording") recorder.stop();
  };

  const record = (opened: MediaStream) => {
    stream = opened;
    if (over) return abort();
    recorder = new MediaRecorder(opened);
    const start = performance.now();
    let spoke = false;
    recorder.ondataavailable = ({ data }) => {
      if (over) return;
      abort();
      onDone(spoke ? data : null);
    };
    recorder.start();
    onStart();
    stopMeasuring = measure(context, opened, (level) => {
      onLevel(shown(level));
      if (!spoke && level > SPEECH_LEVEL) {
        spoke = true;
        onSpeech();
      }
      if (performance.now() - start > LONGEST_MS) finish();
    });
  };
  navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then(record)
    .catch(() => {
      if (over) return;
      abort();
      onBlocked();
    });
  return { finish, abort };
}
