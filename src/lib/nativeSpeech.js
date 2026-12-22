// The phone's own speech-to-text inside the installed app (iPhone, iPad, Android).
// In a browser this does nothing; the browser's speech-to-text is used there instead.
import { Capacitor, registerPlugin } from "@capacitor/core";

const SpeechRecognition = registerPlugin("SpeechRecognition");

export const isNative = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };
export const platform = () => { try { return Capacitor.getPlatform(); } catch { return "web"; } };

// Starts listening. onWords gets the words heard so far. Returns { stop } or null if it can't listen.
export async function startNativeSpeech(onWords, language) {
  if (!isNative() || !Capacitor.isPluginAvailable("SpeechRecognition")) return null;
  try {
    const { available } = await SpeechRecognition.available();
    if (!available) return null;
    let perm = await SpeechRecognition.checkPermissions();
    if (perm.speechRecognition !== "granted") perm = await SpeechRecognition.requestPermissions();
    if (perm.speechRecognition !== "granted") return null;
    // Android hears one phrase at a time, so earlier phrases are kept and the current one added on.
    let kept = ""; let current = "";
    const emit = () => onWords(`${kept} ${current}`.replace(/\s+/g, " ").trim());
    const part = await SpeechRecognition.addListener("partialResults", (d) => { current = d?.matches?.[0] || ""; emit(); });
    let stopped = false;
    const state = await SpeechRecognition.addListener("listeningState", (d) => {
      if (d?.status !== "stopped" || stopped) return;
      if (platform() === "android") { kept = `${kept} ${current}`.trim(); current = ""; listen(); } // keep going after a pause
    });
    const listen = () => SpeechRecognition.start({ language: language || navigator.language || "en-US", partialResults: true, popup: false, maxResults: 1 }).catch(() => {});
    await listen();
    return {
      async stop() {
        stopped = true;
        try { await SpeechRecognition.stop(); } catch { /* already stopped */ }
        await new Promise((r) => setTimeout(r, 400)); // the final words arrive just after stopping
        try { part.remove(); state.remove(); } catch { /* gone */ }
      },
    };
  } catch {
    return null;
  }
}
