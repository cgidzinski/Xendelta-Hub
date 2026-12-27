// Admin wire types and constants, shared by the server (routes/admin/*) and the client (routes/Admin/*).

/** What an audit entry is about, for the log's filter chips. */
export const AUDIT_CATEGORIES = ["Roles", "Storage", "Gems", "Items", "Notify", "Danger", "System"] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export type AuditAction =
  | "role_change"
  | "storage_change"
  | "gem_adjust"
  | "item_give"
  | "item_remove"
  | "avatar_reset"
  | "user_delete"
  | "notify_send"
  | "chats_delete_all"
  | "task_toggle"
  | "backup_create"
  | "backup_restore"
  | "backup_delete"
  | "feedback_update"
  | "feedback_reward"
  | "feedback_resolve"
  | "feedback_delete"
  | "provider_cost_set";

/** Which filter chip each action sits under. */
export const AUDIT_CATEGORY_OF: Record<AuditAction, AuditCategory> = {
  role_change: "Roles",
  storage_change: "Storage",
  gem_adjust: "Gems",
  item_give: "Items",
  item_remove: "Items",
  avatar_reset: "Items",
  user_delete: "Danger",
  notify_send: "Notify",
  chats_delete_all: "Danger",
  task_toggle: "System",
  backup_create: "System",
  backup_restore: "Danger",
  backup_delete: "System",
  feedback_update: "System",
  feedback_reward: "Gems",
  feedback_resolve: "System",
  feedback_delete: "System",
  provider_cost_set: "Gems",
};

export interface AuditEntry {
  _id: string;
  createdAt: string;
  admin: { _id: string; username: string };
  action: AuditAction;
  category: AuditCategory;
  target: {
    type: "user" | "everyone" | "chats" | "task" | "group" | "database" | "feedback" | "billing";
    id?: string;
    label: string;
  };
  /** One readable line: what changed. */
  detail: string;
  /** Structured extras (a broadcast's title and channels, a role change's before and after). */
  meta?: Record<string, unknown>;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ---------- people ----------

export type UserFilter = "all" | "admins" | "buyers" | "new";
export type UserSort = "newest" | "name" | "storage";

export interface AdminUserRow {
  _id: string;
  username: string;
  email: string;
  roles: string[];
  avatar: string;
  joinedAt: string;
  gems: number;
  storage: { used: number; files: number };
}

export interface AdminUserDetail extends AdminUserRow {
  inventory: Array<{ itemKey: string; name: string; used: boolean; purchasedAt: string }>;
  /** Bytes in this person's drive that apps stored for them (chat attachments). */
  appBytes: number;
  providers: string[];
  purchases: { count: number; gems: number };
  badge?: string;
}

/** One stored file on a person's Files tab: what it is, never its contents or a link to them. */
export interface AdminUserFile {
  _id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string;
  /** Where it is kept: "My Drive", or the app that stored it ("Chat"). */
  place: string;
  inTrash: boolean;
}

// ---------- overview, storage, money, system ----------

export type AttentionSeverity = "error" | "warning";
export interface AttentionItem {
  key: string;
  severity: AttentionSeverity;
  title: string;
  detail: string;
  /** Where in the admin to go (a path under /admin). */
  href: string;
  action: string;
}

export interface StorageByApp {
  /** "drive" for My Drive, otherwise the app key ("chat"). */
  key: string;
  label: string;
  bytes: number;
  files: number;
}

export interface AdminOverview {
  people: { total: number; new7: number; new30: number; signupsByDay: Array<{ day: string; count: number }> };
  storage: { used: number; byApp: StorageByApp[] };
  money: { gems30: number; cents30: number; purchases30: number; pending: number };
  tasks: { enabled: number; failing: number };
  attention: AttentionItem[];
  recent: AuditEntry[];
}

export interface AdminStorageReport {
  used: number;
  byApp: StorageByApp[];
  top: Array<{
    _id: string;
    username: string;
    avatar: string;
    used: number;
    files: number;
    appBytes: number;
  }>;
  housekeeping: { abandonedUploads: number; orphanedFiles: number };
}

export type PurchaseStatus = "pending" | "completed" | "failed";
export interface AdminPurchase {
  _id: string;
  createdAt: string;
  user: { _id: string; username: string } | null;
  itemId: string;
  gems: number;
  amountCents: number;
  currency: string;
  provider: string;
  status: PurchaseStatus;
}
export interface AdminMoneyReport {
  summary: {
    cents30: number;
    gems30: number;
    purchases30: number;
    pending: number;
    failed30: number;
    oldestPendingMinutes: number | null;
  };
  purchases: Paged<AdminPurchase>;
  catalogue: Array<{ id: string; name: string; kind: string; price: string }>;
}

/** One cost center's month in the admin billing report. Gems are exact (fractions). */
export interface AdminBillingCenterRow {
  center: string;
  label: string;
  payer: "account" | "house";
  status: "free" | "metered";
  provider: string;
  units: number;
  quantity: number;
  displayUnit: string;
  /** Billed to people and communities at the billed rate (before the free tier). */
  billedPeople: number;
  billedCommunities: number;
  /** What this usage cost us at the cost rate, every account and the house included. */
  costGems: number;
}

export interface AdminBillingProviderRow {
  provider: string;
  label: string;
  /** What the centers on this provider say it cost us, in gems. */
  estimatedGems: number;
  /** What the provider actually billed, as entered by an admin. */
  actualCents: number | null;
  actualGems: number | null;
  /** Billed to people and communities (before the free tier) over the actual cost; null without an actual cost. */
  margin: number | null;
}

export interface AdminBillingReport {
  month: string;
  months: string[];
  everythingFree: boolean;
  billingMargin: number;
  gemsPerDollar: number;
  centers: AdminBillingCenterRow[];
  providers: AdminBillingProviderRow[];
  totals: {
    /** Usage taken off bills by the free tier, by people and by communities. */
    freeTierPeople: number;
    freeTierCommunities: number;
    /** From closed statements: due, collected and left unpaid (whole gems). */
    due: number;
    collected: number;
    unpaid: number;
    statements: number;
  };
}

export type NotifyAudience =
  { type: "everyone" } | { type: "role"; role: string } | { type: "users"; userIds: string[] };
export type NotifyChannel = "inapp" | "socket" | "push" | "email";

export interface AdminSystemReport {
  health: {
    env: string;
    uptimeSeconds: number;
    node: string;
    database: { connected: boolean; name: string; sizeBytes: number; collections: number };
    push: { configured: boolean; devices: number };
  };
  migrations: Array<{ name: string; state: string; appliedAt: string | null }>;
  tasks: Array<{
    _id: string;
    type: string;
    label: string;
    frequency: string | null;
    enabled: boolean;
    nextRun: string | null;
    lastRun: string | null;
    lastError: string | null;
  }>;
  documents: Array<{ label: string; collection: string; bytes: number; percentOfLimit: number }>;
}

// Database backups (routes/admin/backups.ts). They live in the private bucket under BACKUP_PREFIX.
export const BACKUP_PREFIX = "db-backups/";
/** The only object names the backup routes accept: ours, never a path the caller made up. */
export const BACKUP_NAME_PATTERN =
  /^db-backups\/(xendelta-hub-backup|pre-restore|scheduled)-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z\.ndjson\.gz$/;

export interface AdminBackup {
  /** The object name, e.g. db-backups/xendelta-hub-backup-2026-01-01T00-00-00-000Z.ndjson.gz */
  name: string;
  /** "pre-restore" files are the safety snapshot taken just before a restore; "scheduled" ones are the automatic backups. */
  kind: "backup" | "pre-restore" | "scheduled";
  size: number;
  createdAt: string | null;
}

export interface AdminBackupJob {
  id: string;
  kind: "backup" | "restore";
  status: "running" | "done" | "error";
  startedAt: string;
  finishedAt?: string;
  /** The backup written (backup) or restored from (restore). */
  name?: string;
  /** For a restore: the safety snapshot taken first. */
  snapshot?: string;
  error?: string;
  /** For a restore: what was wiped and put back, and any collections that failed. */
  summary?: { collections: number; deleted: number; inserted: number; errors: string[] };
}

export interface AdminBackupsResponse {
  backups: AdminBackup[];
  job: AdminBackupJob | null;
}
