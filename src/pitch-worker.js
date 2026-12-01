import { detectPitch } from "./pitch.js";

let cancelled = false;

self.onmessage = (event) => {
  const { type, payload } = event.data;

  if (type === "cancel") {
    cancelled = true;
    return;
  }

  if (type !== "analyze") return;
  cancelled = false;

  try {
    const result = detectPitch(
      payload.samples,
      payload.options,
      (progress) => {
        if (!cancelled) {
          self.postMessage({ type: "progress", progress });
        }
      },
    );

    if (cancelled) {
      self.postMessage({ type: "cancelled" });
      return;
    }

    const transferable = [
      result.f0.buffer,
      result.confidence.buffer,
      result.rms.buffer,
    ];
    self.postMessage({ type: "complete", result }, transferable);
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
