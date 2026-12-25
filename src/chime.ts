import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useEffect } from 'react';

let player: AudioPlayer | undefined;

/** A soft gong. Mixes with the user's music and is also heard with the silent switch on. */
async function chime() {
  if (!player) {
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false });
    player = createAudioPlayer(require('../assets/rest.wav'));
  }
  await player.seekTo(0);
  player.play();
}

/** Plays the sound when the rest ends while the app is open. Otherwise the notification of `rest.ts` makes the sound. */
export function useRestChime(restEnd?: string) {
  useEffect(() => {
    if (!restEnd) return;
    const end = Date.parse(restEnd);
    if (end <= Date.now()) return;
    const timer = setTimeout(() => {
      // A timer that was asleep in the background is late, the notification was already heard.
      if (Date.now() - end < 1500) chime().catch(() => {});
    }, end - Date.now());
    return () => clearTimeout(timer);
  }, [restEnd]);
}
