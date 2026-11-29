/** A mute with no end is stored as a date far in the future; readers are told only about an end that will come. */
export const muteEnd = (until: Date | null | undefined, now = Date.now()) =>
  until && until.getTime() > now && until.getUTCFullYear() < 9999 ? until.toISOString() : null;
