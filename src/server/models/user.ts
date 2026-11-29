import mongoose, { Schema, type HydratedDocument, type InferSchemaType, type Model } from "mongoose";
import bcrypt from "bcryptjs";

// AUTHENTICATION PROVIDER SCHEMA
const authProviderSchema = new Schema({
  provider: { type: String, required: true }, // 'local', 'google', 'facebook', etc.
  providerId: { type: String }, // Google ID, Facebook ID, etc.
  email: { type: String }, // Email from this provider
  linkedAt: { type: Date, default: Date.now },
  isActive: { type: Boolean, default: true },
});

// INVENTORY ITEM SCHEMA
const inventoryItemSchema = new Schema({
  itemKey: { type: String, required: true },
  name: { type: String },
  description: { type: String },
  image: { type: String },
  redeemable: { type: Boolean },
  purchasedAt: { type: Date, default: Date.now },
  used: { type: Boolean, default: false },
  usedAt: { type: Date },
});

//USER
const userSchema = new Schema({
  name: { type: String },
  username: { type: String },
  email: { type: String, lowercase: true, trim: true, unique: true, sparse: true, index: true },
  avatar: { type: String, default: "/avatars/default-avatar.png" }, // Direct GCS public URL or local default
  roles: [{ type: String }],
  password: { type: String }, // For local authentication
  // Premium currency, bought in the shop (docs/monetization.md). New accounts start with none.
  gems: { type: Number, default: 0 },
  // The last gem transactions applied to this balance (billing/ledger.ts), so a retried transfer can't apply twice.
  // Never sent anywhere: `select: false` keeps it out of every query unless asked for.
  gemTxApplied: { type: [Schema.Types.ObjectId], default: [], select: false },
  authProviders: [authProviderSchema], // Multiple authentication methods
  resetPassword: {
    token: { type: String },
    expires: { type: Date },
  },
  // A new address waiting for its confirm link (routes/emailChange.ts). Only the token's hash is stored; the address
  // only replaces `email` once the link emailed to it is opened.
  pendingEmail: {
    email: { type: String },
    token: { type: String },
    expires: { type: Date },
  },
  // Presence (shared/presence.ts): what the person chose to show, and an optional status line that can expire.
  presence: {
    choice: { type: String, enum: ["online", "idle", "dnd", "invisible"], default: "online" },
    customStatus: {
      text: { type: String },
      emoji: { type: String },
      expiresAt: { type: Date },
    },
  },
  pinnedApps: [{ type: String }],
  // What Home's feed hides for this person: whole apps, single spaces ("<app>:<id>") and single events.
  feedPrefs: {
    mutedApps: { type: [String], default: [] },
    mutedSpaces: { type: [String], default: [] },
  },
  hiddenActivityIds: { type: [String], default: [] },
  // People this person blocked (social/policy.ts): neither side can message or invite the other, and their messages
  // are folded away in shared chats. Private: never part of PUBLIC_USER_FIELDS.
  blockedUserIds: { type: [String], default: [] },
  // Preferred IANA timezone. Empty/absent means "follow my browser" — the default, and
  // a thing only the client can resolve, so the effective zone is sent with each request
  // that buckets by time rather than inferred here.
  timezone: { type: String },
  // "light" | "dark" | "system". Absent means "never chosen" and defaults to dark on the
  // client; "system" is an explicit choice to follow the OS, which only the browser can
  // resolve, so it is not itself a color.
  theme: { type: String, enum: ["light", "dark", "system"] },
  // Interac e-transfer destination, shown to fellow XenSplit group members when they
  // settle up with this user. `currency` is what the handle accepts money in.
  etransfer: {
    handle: { type: String }, // email address or phone number
    currency: { type: String },
  },
  inventory: [inventoryItemSchema],
  // What the person wears, per slot, as item keys (shared/cosmetics.ts). Sent with their public info.
  cosmetics: {
    badge: { type: String },
    frame: { type: String },
    nameColour: { type: String },
  },
  notificationsLastCheckedAt: { type: Date },
  notificationPrefs: {
    // Legacy global email switch, no longer read or written: email is chosen per app now (emailApps).
    email: { type: Boolean, default: true },
    // Per-app switches that are off, as "app:way" (shared/notificationApps.ts), e.g. "xenroutine:push". Everything else is on.
    muted: { type: [String], default: [] },
    // The apps this person chose to be emailed about. Email is opt-in, so an app is off until it is listed here. Push
    // has no flag of its own: it depends on the device having a push subscription (models/pushSubscription.js).
    emailApps: { type: [String], default: [] },
  },
});
export type UserAttrs = InferSchemaType<typeof userSchema>;
type AuthProviderEntry = UserAttrs["authProviders"][number];
export type UserDocument = HydratedDocument<UserAttrs, UserMethods>;

/** Instance methods, attached below with userSchema.method(). */
export interface UserMethods {
  generateHash(password: string): string;
  validPassword(password: string): boolean;
  addAuthProvider(
    provider: string,
    providerId: string | null | undefined,
    email: string | null | undefined,
  ): Promise<UserDocument>;
  removeAuthProvider(provider: string): Promise<UserDocument>;
  hasAuthProvider(provider: string): boolean;
  getActiveProviders(): AuthProviderEntry[];
}

userSchema.method("generateHash", function (this: UserDocument, password: string) {
  // Cost 12 for new hashes; existing cost-8 hashes from the old library still verify.
  return bcrypt.hashSync(password, 12);
});
userSchema.method("validPassword", function (this: UserDocument, password: string) {
  return bcrypt.compareSync(password, this.password as string);
});

// Helper methods for authentication providers
userSchema.method(
  "addAuthProvider",
  function (
    this: UserDocument,
    provider: string,
    providerId: string | null | undefined,
    email: string | null | undefined,
  ) {
    // Check if provider already exists
    const existingProvider = this.authProviders.find((p) => p.provider === provider);
    if (existingProvider) {
      existingProvider.providerId = providerId;
      existingProvider.email = email;
      existingProvider.isActive = true;
      existingProvider.linkedAt = new Date();
    } else {
      this.authProviders.push({
        provider: provider,
        providerId: providerId,
        email: email,
        linkedAt: new Date(),
        isActive: true,
      });
    }
    return this.save();
  },
);

userSchema.method("removeAuthProvider", function (this: UserDocument, provider: string) {
  const providerIndex = this.authProviders.findIndex((p) => p.provider === provider);
  if (providerIndex !== -1) {
    this.authProviders[providerIndex].isActive = false;
    return this.save();
  }
  return Promise.resolve(this);
});

userSchema.method("hasAuthProvider", function (this: UserDocument, provider: string) {
  return this.authProviders.some((p) => p.provider === provider && p.isActive);
});

userSchema.method("getActiveProviders", function (this: UserDocument) {
  return this.authProviders.filter((p) => p.isActive);
});

// The inferred model type does not know about the methods attached above, so state it once here.
const User = mongoose.model("User", userSchema) as unknown as Model<UserAttrs, object, UserMethods>;
//
export { User };
