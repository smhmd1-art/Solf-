import { playTick } from "./solf-sound";

export function gentleNotification() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(35);
  // Sound is optional; browser autoplay policy must never interrupt chat.
  playTick();
}
