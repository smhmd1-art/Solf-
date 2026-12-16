// A postal envelope is an ordinary chat message whose body starts with this marker,
// so it travels over the existing messages table and realtime channel unchanged.
export const ENVELOPE_PREFIX = "::ENVELOPE::";
export const MESSAGE_MAX = 1000;
export const ENVELOPE_PREVIEW = "✉️ ظرف بريدي";

export function isEnvelope(body: string) {
  return body.startsWith(ENVELOPE_PREFIX);
}

export function envelopeText(body: string) {
  return isEnvelope(body) ? body.slice(ENVELOPE_PREFIX.length) : body;
}

// The marker counts toward the 1000-character limit the database enforces.
export function wrapEnvelope(text: string) {
  return ENVELOPE_PREFIX + text.trim().slice(0, MESSAGE_MAX - ENVELOPE_PREFIX.length);
}

// What a reply quote or preview shows: never the hidden letter, never the raw marker.
export function previewText(body: string) {
  return isEnvelope(body) ? ENVELOPE_PREVIEW : body;
}
