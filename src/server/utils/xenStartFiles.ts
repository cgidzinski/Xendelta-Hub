// An uploaded XenStart background is an app file (utils/appFiles.ts) with `source: { app: "xenstart", ref: <userId> }`:
// private, and counted toward the person's storage like any file. A person has one page, so the ref is the person, and
// the page points at its one file (`backgroundFile`).

import { XenStart } from "../models/xenstart";
import { registerDriveSource } from "./driveSources";
import { removeAppFiles, storeAppFiles } from "./appFiles";

export const XENSTART_SOURCE = "xenstart";

registerDriveSource(XENSTART_SOURCE, {
  label: "XenStart",
  verify: async (userId, ref) => ref === userId,
  describe: async (_userId, refs) => new Map(refs.map((ref) => [ref, "Page background"])),
  onRemoved: async (ref, fileIds) => {
    await XenStart.updateOne({ owner_id: ref, backgroundFile: { $in: fileIds } }, { $unset: { backgroundFile: 1 } });
  },
});

/** Store a processed background (WebP) for this person. Refused (402) when they can't store more. */
export async function storeBackground(userId: string, buffer: Buffer) {
  const file = { buffer, name: "background.webp", mimeType: "image/webp" };
  const [stored] = await storeAppFiles(userId, { app: XENSTART_SOURCE, ref: userId }, [file]);
  return stored._id;
}

/** Delete a background no page uses. The save it belongs to is already decided, so a failure is only logged. */
export async function removeBackground(fileId: string | { toString(): string }): Promise<void> {
  await removeAppFiles([fileId]).catch((error) => console.error(">>> XenStart background not removed:", error));
}
