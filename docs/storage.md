# Where uploads live, and what counts toward storage

## The buckets

Files live in two Cloudflare R2 buckets, reached through the S3 API (`src/server/storage/`; they were on Google Cloud
Storage until #375, with the same keys):

- **private** (`R2_PRIVATE_BUCKET`): every XenDrive file (app photos and chat attachments included) and database backups.
  Only read through short-lived signed links (`generateSignedUrl`) or streamed by the server (public share links).
- **public** (`R2_PUBLIC_BUCKET`): profile and group pictures, custom emoji, Recipaint and blog images, served at
  `STORAGE_PUBLIC_BASE_URL` (the bucket's custom domain).

Server code goes through `privateStore` / `publicStore` (`storage/index.ts`) or the helpers in `utils/storageUtils.ts`,
never the SDK directly. Chunked XenDrive uploads are R2 multipart uploads, one part per 10 MB chunk (R2 needs every part
but the last to be at least 5 MB). `STORAGE_DRIVER=memory` keeps both buckets in memory: the tests use it, and so can
local development without R2 keys. Downloads from R2 cost nothing, so only storage is a cost (`docs/billing.md`).

## Folders

The buckets are laid out so they can be audited by folder: one folder per app, then one per space, never deeper.

| Bucket | Folder | What |
|---|---|---|
| private | `xendrive/<userId>/` | files uploaded straight to XenDrive |
| private | `chat/<conversationId>/` | attachments and voice messages (DMs, groups, community channels) |
| private | `xensplit/<groupId>/` | expense photos |
| private | `xenbudget/<bookId>/` | item photos |
| private | `xenroutine/<routineId>/` | "done" photos |
| private | `xennote/<noteId>/` | note photos (per note: a note can move between notebooks) |
| private | `xenstart/<userId>/` | the XenStart page's uploaded background (one per person) |
| private | `xenkitchen/<itemId>/` | recipe photos (per recipe: a recipe can move between books) |
| private | `xenkitchen-book/<bookId>/` | a recipe book's cover picture (one per book) |
| private | `thumbs/<path>.webp` | the ~320 px WebP beside any private file that gets one (`utils/xendriveThumbs.ts`) |
| private | `db-backups/` | database backups |
| public | `avatar/`, `emoji/<scope>/`, `blog-assets/`, `recipaint-assets/` (+ `thumbs/`), `xensplit-group-images/` | public images |

`storageKeyFor` (`utils/xendriveUtils.ts`) decides a private file's path: `<source.app>/<source.ref>/<name>` for a file an
app stores, `xendrive/<userId>/<name>` otherwise. The migration `1795400000000-storage-folders` moved older files
(`xendrive/<userId>/` app files, `xensplit-images/`, `xenbudget-images/`) into these folders.

## File records (#380)

Every object in either bucket has one `FileRecord` (`models/fileRecord.ts`): bucket, key (unique per bucket), size, type,
name, who uploaded it, **who pays** (`payer`: a person, a community or the house), its **space** (`app` and `ref`, which is
also its folder) and the keys of its thumbnail and preview. They are what storage billing sums per payer (#370).

- A private file's record **reuses its `XenDriveFile` `_id`**, so the photos and chat attachments that already point at a
  file point at its record too. Only the XenDrive item points at the record (`XenDriveFile.file`, indexed, set for files
  uploaded straight to XenDrive); the record never links back.
- Created and removed next to the bytes by the write path: `storeAppFiles`, `copyAppFiles` and `removeAppFiles`
  (`utils/appFiles.ts`), `finalizeChunkedUpload` (XenDrive and chat uploads), the thumbnail job, `deleteFromStorage`, and
  `uploadToStorage` for public files (it takes the record's details). `utils/fileRecords.ts` holds the helpers. A record that
  can't be saved is logged and never fails the upload.
- **Who pays** is set when the file is created (`payerFor`, `utils/fileRecords.ts`): the uploader, unless the app names someone
  else for that space (`DriveSourceApp.payer`). A community channel's attachments and the community's custom emoji are paid
  by the community (#356): they don't count toward the uploader's quota, the uploader still sees and can delete their own
  channel files in the storage viewer, and `storageUsedBy` sums a payer's files. A channel file is deleted with its last
  message, its channel or its community (`chat/files.ts`). A DM's or group's attachments stay the sender's.
  A XenForms picture is paid by the form's owner, whoever added it, and the owner's allowance is what the upload is
  checked against (`utils/xenForms.ts`); handing a form to someone else moves its pictures to the new owner's bill.
- Public files have records too: avatars and XenSplit group pictures and blog images (house), custom emoji (the community, or the person who added it to a group chat) and Recipaint
  images (the uploader).
- The migration `1795600000000-file-records` makes the records for everything already stored. `npm run db:stats` lists XenDrive
  files without one.
- **App files are only records.** A chat attachment or a photo in XenSplit, XenBudget, XenNote, XenKitchen or XenRoutine has
  a `FileRecord` and no XenDrive item (migration `1795700000000-app-files-to-records`); a file uploaded straight to XenDrive
  has both, with one id. The storage viewer, chat attachments, quota usage, the admin storage pages, the thumbnail job
  and account deletion all read the records. The thumbnail status and the thumbnail live on the record. A XenDrive item holds only its owner, folder, name, link and the `file` that points at its record
  (`withRecords` in `models/xendriveFile.ts` reads the file's path, size, type and thumbnail from there); migration
  `1795900000000-slim-drive-files` removes the old fields.

## Cleaning up

Whatever deletes a record deletes its file in the same request: an app's photos through `removeAppFiles`, Recipaint
images through `releaseRecipaintImages` (only once no recipe uses them; a clone gets its own copies), an account's files
through `removeAccountFiles` when an admin deletes it. Two things are deliberately kept for a while: chat attachments stay
in the sender's storage viewer after the message goes, and a deleted XenSplit expense keeps its photos for 30 days
so restoring it brings them back (the `xensplit-deleted-photos` job removes them after).

Anything left over (an upload whose recipe was never saved, a crash mid-delete) is found by:

```bash
npm run storage:orphans              # dry run: lists unused files per folder, changes nothing
npm run storage:orphans -- --delete  # deletes them
```

Run it with the database the buckets belong to (production's database with production's buckets). Pointed at another
database, nearly every file looks unused, so `--delete` refuses when a bucket would lose more than a quarter of its files;
`--force` overrides that once the dry run has been checked.

An object is used when a file record names it (as its key, thumbnail or preview), or when it's a database backup. An
object with no record is an orphan; nothing else in the database is read, so a file a document still points at can never be
deleted by the sweep. Files under a day old are never touched. Records whose object is missing are listed, not changed.


Every file a person uploads has a `FileRecord` in the private bucket (and, for XenDrive uploads, a XenDrive item). **There is no
storage quota.** Each file is paid for by its payer in gems, by the month (`docs/billing.md`): 15 gems per GB-month at cost,
18.75 billed, with a free monthly allowance of gems for every person (2,000) and community (5,000). A payer who has used the allowance and has no gems
can't store more (`assertCanStore`, a 402) but nothing is ever deleted and their own files stay open. `usageFor`
(`src/server/utils/xendriveUtils.ts`) only reports how much a person stores; it limits nothing.

| Where | Stored as | Bucket | Size limit | Paid by |
|---|---|---|---|---|
| **XenDrive** uploads | XenDrive item + record | private | `MAX_XENDRIVE_SIZE` | the owner |
| Chat attachments | record, `space: { app: "chat", ref: conversationId }` | private | `MAX_XENDRIVE_SIZE` | the sender (the community in a channel) |
| XenSplit expense photos | record, `ref` = group id | private | 10 MB each, 10 per expense | the uploader |
| XenBudget item photos | record, `ref` = book id | private | 10 MB each, 10 per item | the uploader |
| XenNote photos | record, `ref` = note id | private | 15 MB each (resized), 10 per note | the uploader |
| XenRoutine "done" photos | record, `ref` = routine id, on a history entry | private | 15 MB each (resized), 5 per "done" | the uploader |
| XenKitchen photos | record, `ref` = item id | private | 15 MB each (resized), 10 per item | the uploader |
| XenForms pictures (header, image blocks) | record, `ref` = form id | private | 15 MB each (resized), 50 per form | the form's owner, whoever added it |
| XenStart background | record, `ref` = user id, one per page (`backgroundFile`) | private | 10 MB (resized), one per person | the person |
| Custom emoji | `routes/emoji.ts` | public | resized | the community, or whoever added it to a group chat |
| XenSplit group image | `mediaUtils.uploadXenSplitGroupImageFile` | public | resized, one per group | the house |
| Avatars | `mediaUtils.uploadAvatarFile` | public | 5 MB, resized, one per person | the house |
| Blog assets (admin) | `mediaUtils.uploadBlogAsset` | public | `MAX_BLOG_ASSET_SIZE`, admins only | the house |
| Recipaint assets | `mediaUtils.uploadRecipaintAsset` (+ thumbnail) | public | 10 MB each, no count cap | the uploader |

Per-file size limits (multer, `src/server/config/multer.ts`) and per-item photo counts bound what one item can hold.

## How an app stores files in XenDrive (built for chat attachments, #175)
A chat upload is a real `XenDriveFile` owned by the sender with `source: { app: "chat", ref: <conversationId> }` and no
folder. The pieces:

- **`utils/driveSources.ts`** is the registry. An app calls `registerDriveSource(app, { label, verify, describe })` once
  (chat does it in `chat/service.ts`): `verify` says whether a person may store files for a `ref` (chat: they are a
  member), `describe` names each `ref` for the person ("Weekend trip"). XenDrive never learns what a chat is.
- **Uploading** uses the ordinary chunked flow. `POST /api/xendrive/initiate` takes an optional `source`; it is checked with
  `assertDriveSource` and refused together with a folder. The quota check runs only if the source says its files count. The upload session
  carries the tag to the finished file. On the client, `uploadOne({ file, source })`.
- **The drive's own lists.** `driveOnly` is merged into My Drive and folder contents, search, recent, shared, and the overview,
  so tagged files stay out of them. XenDrive's own file routes (`/api/xendrive/files/:id` and friends) return 404 for a tagged
  file: they are viewed, downloaded and deleted from the storage viewer instead.
- **The storage viewer** (`GET /api/storage/app-files`, with `/api/xendrive/app-files` kept as an alias for one release) lists
  them grouped by app and then by `ref`, with sizes, download, delete and "Delete all" per group, so people can free the space.
  The Billing page links to it ("See where your storage is used"). Index `{ owner_id, "source.app", createdAt }`.
- **Paying.** The finished file's payer comes from the source (`DriveSourceApp.payer`, the uploader unless the app says otherwise).
- **Choosing an existing XenDrive file** in an app attaches it by id: no copy, no extra storage, no tag.
- **Access for others.** The file stays private in the uploader's drive. Chat members download an attachment through
  `GET /api/chat/conversations/:id/messages/:seq/attachments/:fileId`, which checks membership and that the file is on that
  message, then signs a short-lived link.

## How the other apps use it (#232)
XenSplit, XenBudget, XenNote and XenKitchen store photos as tagged files through `utils/appFiles.ts`:

- `storeAppFiles(userId, { app, ref }, files)`: checks the person may store for that `ref` (`assertDriveSource`), checks the
  quota when the app says the files count, uploads to the private bucket, and creates the tagged files. All or nothing:
  if one upload or record fails, what was stored is removed.
- `copyAppFiles(userId, { app, ref }, origins)`: gives the person their own copy of each photo, copied inside storage.
  XenKitchen uses it when an item is duplicated, copied to another book or saved from a shared link. Every copy is its own
  file, so deleting one item never touches another's photos.
- `removeAppFiles(ids)`: deletes the files and their bytes. `signedUrlsFor(ids, minutes)`: short-lived links.
- Each app's source is registered next to its code (`utils/xensplitFiles.ts`, `xenBudgetFiles.ts`, `xenNoteFiles.ts`,
  `xenKitchenFiles.ts`). It says who may store files for a `ref`, names each `ref` for the person, whether the files count,
  and what to do when the person deletes a file from the storage viewer (`onRemoved`: pull it off the expense, item or note).
- An image on an expense, item or note is `{ file_id, uploaded_by }`. `gcs_path` (and XenKitchen's `url`) are the old
  shape; the migration `1794700000000-app-photos-to-xendrive` links existing photos and removes them.
- A photo belongs to **whoever uploaded it**, not to the group, book or notebook. Leaving a shared space keeps the person's
  photos in the storage viewer (listed as "A group you're no longer in") until they delete them, and deleting one
  removes it from the space. Deleting the expense's group, the item, the note or the book deletes the photos too.
- The ref is the thing the photo is on, so "Delete all" in the storage viewer means something: the group for XenSplit and the
  book for XenBudget; the note for XenNote and the item for XenKitchen, because those can move between notebooks and books.

**Visibility.** Tagged files are hidden from My Drive, folders, search and recent, so a person sees only what they uploaded to
XenDrive. They are listed in the storage viewer (`/internal/storage`), marked "From <app>", where the uploader can delete them.

**The migration** tags every existing photo for its owner (the group, book or note owner; XenKitchen's item creator): nobody
recorded who uploaded a photo. XenSplit, XenBudget and XenNote photos
stay where they are (the record's `storage_path` is the old path). XenKitchen photos are copied from the public bucket to the
private one; the public original is deleted only after the item points at the copy. Rehearse it on a restored copy
(`migrations/README.md`).

Storage is billed in gems: see `docs/billing.md`.

## Share links: passwords, expiry and download counts
- A file's own link and a folder's link can each have a **password** and an **expiry**. Passwords are bcrypt hashes
  (`utils/sharePasswords.ts`): the owner can set, replace or remove one but never read it back, and no API returns it
  (`hasPassword` only). A visitor sends it as `?password=`, for a file (`/api/xendrive/download/:token`) and for a folder
  (`/api/xendrive/public/folder/:token`, and its `/files/:fileId`).
- A folder link answers a wrong or missing password with **403**, never 401: the client treats any 401 as an expired
  sign-in and clears the token, which would sign the owner out when they open their own link in the same browser.
  `GET /api/xendrive/public/folder/:token/info` tells a visitor whether a password is needed without failing.
- A folder link's password, expiry and tally live under `share` on the folder and survive turning the link off and on, and
  replacing it. A file inside a shared folder is still served with the folder's password only, not its own.
- Every public download counts (`downloads`, `lastDownloadedAt` on the file; `share.downloads` and
  `share.lastDownloadedAt` on the folder for downloads made through its link). Only a download that is actually sent
  counts, not one refused for a password or expiry.
- `XenDriveFile.password` is the old plain-text field. It is kept in the schema only so a link keeps its password in the
  moments between a deploy and `migrations/1794900000000-xendrive-password-hash.ts`, which hashes it and removes it. The
  migration can't be reversed; restore from a backup to go back.

## Database backups
Admin-made database backups live in the private bucket under `db-backups/` (`docs/admin.md`). They are not XenDrive files and don't
count toward anyone's quota. There is no retention yet: delete old ones from the System page.
