// An uploaded XenStart background moves out of the page's document into the private bucket (docs/storage.md), with a file
// record paid by the person, so it counts toward their storage like any other file (#563). The page then points at the
// record (`backgroundFile`) instead of holding the image (`backgroundImage`).
//
// The image is stored under a name made from its old id, and the document only changes once it is there, so a stopped run
// loses nothing and can be repeated. The revision goes up so a tab still open from before is refused as out of date. A
// page whose owner's account is gone keeps nothing: nobody can see it, and nobody could be billed for it.
import { randomUUID } from "node:crypto";
import { mongo, Types, type Connection } from "mongoose";
import { privateStore } from "../src/server/storage";

const APP = "xenstart";
const keyFor = (owner: string, imageId: string) => `${APP}/${owner}/background-${imageId}.webp`;

export async function up(connection: Connection): Promise<void> {
  const pages = connection.collection("xenstarts");
  const records = connection.collection("filerecords");
  let moved = 0;
  for await (const { _id } of pages.find({ backgroundImage: { $exists: true } }, { projection: { _id: 1 } })) {
    const page = await pages.findOne({ _id });
    const image = page?.backgroundImage;
    if (!page || !image) continue;
    const owner = String(page.owner_id);
    const unchanged = { _id, "backgroundImage.id": image.id };
    const user =
      Types.ObjectId.isValid(owner) &&
      (await connection.collection("users").findOne({ _id: new Types.ObjectId(owner) }, { projection: { _id: 1 } }));
    if (!user) {
      await pages.updateOne(unchanged, { $unset: { backgroundImage: "" }, $inc: { revision: 1 } });
      continue;
    }

    const body = Buffer.from(image.data instanceof mongo.Binary ? image.data.buffer : image.data);
    const key = keyFor(owner, image.id);
    await privateStore.put(key, body, {
      contentType: "image/webp",
      cacheControl: "no-cache, no-store, must-revalidate",
    });
    await records.updateOne(
      { bucket: "private", key },
      {
        $setOnInsert: {
          size: body.length,
          mimeType: "image/webp",
          name: "background.webp",
          uploadedBy: user._id,
          payer: { type: "user", id: owner },
          space: { app: APP, ref: owner },
          thumbStatus: "pending",
          createdAt: new Date(),
        },
      },
      { upsert: true },
    );
    const record = await records.findOne({ bucket: "private", key });
    const { modifiedCount } = await pages.updateOne(unchanged, {
      $set: { backgroundFile: record!._id },
      $unset: { backgroundImage: "" },
      $inc: { revision: 1 },
    });
    if (modifiedCount) moved += 1;
    else {
      // Replaced or removed while this ran. Running it again moves the image that is there now.
      await records.deleteOne({ _id: record!._id });
      await privateStore.delete(key);
    }
  }
  console.log(`xenstart-background-files: moved ${moved} backgrounds`);
}

export async function down(connection: Connection): Promise<void> {
  const pages = connection.collection("xenstarts");
  const records = connection.collection("filerecords");
  for await (const page of pages.find({ backgroundFile: { $exists: true } })) {
    const record = await records.findOne({ _id: page.backgroundFile });
    const chunks: Buffer[] = [];
    if (record) for await (const chunk of await privateStore.read(record.key)) chunks.push(Buffer.from(chunk));
    const { modifiedCount } = await pages.updateOne(
      { _id: page._id, backgroundFile: page.backgroundFile },
      {
        ...(record && { $set: { backgroundImage: { id: randomUUID(), data: Buffer.concat(chunks) } } }),
        $unset: { backgroundFile: "" },
        $inc: { revision: 1 },
      },
    );
    if (!record || !modifiedCount) continue;
    await records.deleteOne({ _id: record._id });
    for (const key of [record.key, record.thumbKey, record.previewKey]) if (key) await privateStore.delete(key);
  }
}
