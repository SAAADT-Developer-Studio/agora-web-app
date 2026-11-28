/** Shared copy for the /kontakt form. The action returns these; the form displays them. */
export const FEEDBACK_MESSAGE_MAX = 5000;

/**
 * URL-encoded form overhead plus the message cap. Rejected before the body
 * is parsed when Content-Length is present.
 */
export const FEEDBACK_BODY_MAX_BYTES = 24 * 1024;

export const feedbackCopy = {
  messageEmpty: "Napiši vsaj nekaj besed.",
  messageTooLong: "Sporočilo je predolgo. Skrajšaj ga na 5000 znakov.",
  emailInvalid:
    "E-poštni naslov ni veljaven. Popravi ga ali pusti polje prazno.",
  kindMissing: "Izberi, o čem nam pišeš.",
  rateBurst:
    "Preveč sporočil v kratkem času. Počakaj nekaj minut in poskusi znova.",
  rateDaily:
    "Danes smo prejeli že veliko tvojih sporočil. Poskusi znova jutri.",
  duplicate:
    "To sporočilo smo ravnokar prejeli. Počakaj malo, preden ga pošlješ znova.",
  unavailable:
    "Sporočila trenutno ne moremo sprejeti. Poskusi znova čez nekaj minut ali piši na info@vidik.si.",
} as const;
