import { useEffect, useState } from 'react';

/** Speaks text aloud, preferring the chosen voice, then a local English voice (works offline). */
export function speak(text: string, voiceURI = ''): boolean {
  const synth = globalThis.speechSynthesis;
  if (!synth) return false;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = synth.getVoices();
  utterance.voice =
    voices.find((v) => v.voiceURI === voiceURI) ??
    voices.find((v) => v.localService && v.lang.startsWith('en')) ??
    voices.find((v) => v.lang.startsWith('en')) ??
    null;
  synth.speak(utterance);
  return true;
}

/** English voices, refreshed when the browser finishes loading them. */
export function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const synth = globalThis.speechSynthesis;
    if (!synth) return;
    const load = () => setVoices(synth.getVoices().filter((v) => v.lang.startsWith('en')));
    load();
    synth.addEventListener('voiceschanged', load);
    return () => synth.removeEventListener('voiceschanged', load);
  }, []);
  return voices;
}
