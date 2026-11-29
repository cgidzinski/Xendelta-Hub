import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import sharp from "sharp";
import { uploadXenFormsImages } from "../../config/multer";
import { MAX_XENFORMS_IMAGES } from "../../constants";
import { AppError, callerId } from "../../utils/http";
import { removeAppFiles, signedUrlsFor } from "../../utils/appFiles";
import { validateParams, xenFormIdParamSchema, xenFormImageParamSchema } from "../../utils/validation";
import { formChanged, serializeForm, storeFormImages, unusedPictures } from "../../utils/xenForms";
import { handle, loadForm } from "./shared";

// Pictures in a form: the header, and image blocks between questions. Every picture is paid for by the form's owner,
// whoever adds it (utils/xenForms.ts registers the payer). An image block is added in two steps: the picture is uploaded
// here and its id goes into the form's content on the next save, which checks the id belongs to this form.

const MAX_EDGE = 1600;
const HEADER = { width: 1600, height: 400 };

const receivePicture = (req: Request, res: Response, next: NextFunction) =>
  uploadXenFormsImages.single("image")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      return next(new AppError(400, err.code === "LIMIT_FILE_SIZE" ? "That picture is too big" : err.message));
    }
    next(err);
  });

const renamed = (name: string, ext: string) => `${name.replace(/\.[^.]+$/, "") || "picture"}.${ext}`;

async function readPicture(file: Express.Multer.File | undefined, header: boolean) {
  if (!file) throw new AppError(400, "Choose a picture");
  if (file.mimetype === "image/gif" && !header)
    return { buffer: file.buffer, mimeType: "image/gif", name: file.originalname };
  try {
    const image = sharp(file.buffer).rotate();
    const buffer = await (
      header
        ? image.resize(HEADER.width, HEADER.height, { fit: "cover", position: "attention" })
        : image.resize(MAX_EDGE, MAX_EDGE, { fit: "inside", withoutEnlargement: true })
    )
      .webp({ quality: 82 })
      .toBuffer();
    return { buffer, mimeType: "image/webp", name: renamed(file.originalname, "webp") };
  } catch {
    throw new AppError(400, `Couldn't read "${file.originalname}". Try a JPEG or PNG.`);
  }
}

export function registerFormImageRoutes(app: any) {
  // A picture for an image block. Answers with its id and a link; the builder puts the block in the form.
  app.post(
    "/api/xenforms/forms/:id/images",
    validateParams(xenFormIdParamSchema),
    receivePicture,
    handle(async (req: Request, res: Response) => {
      const uid = callerId(req);
      const form = await loadForm(req, "edit");
      if (form.images.length >= MAX_XENFORMS_IMAGES)
        throw new AppError(400, `A form can have ${MAX_XENFORMS_IMAGES} pictures`);
      const [stored] = await storeFormImages(uid, form, [await readPicture(req.file, false)]);
      form.images.push(stored._id);
      try {
        await form.save();
      } catch (error) {
        await removeAppFiles([stored._id]);
        throw error;
      }
      const url = (await signedUrlsFor([stored._id], 60)).get(String(stored._id)) ?? null;
      res.json({ status: true, message: "Uploaded", data: { file_id: String(stored._id), url } });
    }),
  );

  // An uploaded picture that never made it into the form (the person cancelled).
  app.delete(
    "/api/xenforms/forms/:id/images/:fileId",
    validateParams(xenFormImageParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, "edit");
      const fileId = String(req.params.fileId);
      if (!unusedPictures(form).includes(fileId)) throw new AppError(400, "That picture is still in the form");
      form.set(
        "images",
        form.images.filter((id) => String(id) !== fileId),
      );
      await form.save();
      await removeAppFiles([fileId]);
      res.json({ status: true, message: "Removed" });
    }),
  );

  app.put(
    "/api/xenforms/forms/:id/header",
    validateParams(xenFormIdParamSchema),
    receivePicture,
    handle(async (req: Request, res: Response) => {
      const uid = callerId(req);
      const form = await loadForm(req, "edit");
      if (form.images.length >= MAX_XENFORMS_IMAGES)
        throw new AppError(400, `A form can have ${MAX_XENFORMS_IMAGES} pictures`);
      const [stored] = await storeFormImages(uid, form, [await readPicture(req.file, true)]);
      const previous = form.theme?.header_file_id ? String(form.theme.header_file_id) : null;
      form.set("theme.header_file_id", stored._id);
      form.set("images", [...form.images.filter((id) => String(id) !== previous), stored._id]);
      try {
        await form.save();
      } catch (error) {
        await removeAppFiles([stored._id]);
        throw error;
      }
      if (previous) await removeAppFiles([previous]);
      formChanged(form);
      res.json({ status: true, message: "Saved", data: { form: await serializeForm(form, uid) } });
    }),
  );

  app.delete(
    "/api/xenforms/forms/:id/header",
    validateParams(xenFormIdParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, "edit");
      const previous = form.theme?.header_file_id ? String(form.theme.header_file_id) : null;
      form.set("theme.header_file_id", undefined);
      if (previous)
        form.set(
          "images",
          form.images.filter((id) => String(id) !== previous),
        );
      await form.save();
      if (previous) await removeAppFiles([previous]);
      formChanged(form);
      res.json({ status: true, message: "Removed", data: { form: await serializeForm(form, callerId(req)) } });
    }),
  );
}
