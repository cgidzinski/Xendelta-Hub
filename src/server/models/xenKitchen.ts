import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { MEAL_PLAN_NAME_MAX, PLAN_SLOTS, PLAN_TEXT_MAX } from "../../shared/xenkitchen/shopping";

// A recipe book is the unit of sharing: items and categories belong to a book, and people
// are members of it. Everything in a shared book is shared with everyone in it.
const bookMemberSchema = new Schema(
  {
    user_id: { type: String, required: true },
    role: { type: String, enum: ["owner", "editor", "viewer"], default: "editor" },
    added_at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const bookSchema = new Schema({
  name: { type: String, required: true, maxlength: 60 },
  description: { type: String, default: "", maxlength: 500 },
  icon: { type: String, default: "restaurant", maxlength: 30 },
  color: { type: String, default: "#ff8a65", maxlength: 9 },
  members: { type: [bookMemberSchema], default: [] },
  // The book's cover picture: a private XenDrive file (source `xenkitchen-book`, ref = this book), shown through a signed link.
  cover: { file_id: { type: Schema.Types.ObjectId, ref: "XenDriveFile", default: undefined } },
  // Set on the starter book made automatically for this user. The unique index makes that
  // creation safe when several first-visit requests arrive at once: only one can insert.
  default_for: { type: String, default: undefined },
  share: {
    enabled: { type: Boolean, default: false },
    token: { type: String, default: undefined },
  },
  created_at: { type: Date, default: Date.now },
});

bookSchema.index({ "members.user_id": 1 });
bookSchema.index({ default_for: 1 }, { unique: true, sparse: true });
bookSchema.index({ "share.token": 1 }, { unique: true, sparse: true });

// A category decides which fields its items show. "recipe" is ingredients + steps;
// "instructions" is the heating directions off a box (oven/microwave/air fryer...).
const categorySchema = new Schema({
  book_id: { type: Schema.Types.ObjectId, ref: "XenKitchenBook", required: true },
  name: { type: String, required: true, maxlength: 40 },
  icon: { type: String, default: "restaurant", maxlength: 30 },
  color: { type: String, default: "#8d6e63", maxlength: 9 },
  layout: { type: String, enum: ["recipe", "instructions"], default: "recipe" },
  order: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now },
});

categorySchema.index({ book_id: 1, order: 1 });

// Each photo is a XenDriveFile owned by whoever uploaded it (source `xenkitchen`, ref = the item), kept private and
// shown through short-lived signed links. `gcs_path` and `url` belong to a photo from before that, stored in the
// public bucket; the migration moves it and they go away.
const imageSchema = new Schema({
  file_id: { type: Schema.Types.ObjectId, ref: "XenDriveFile" },
  uploaded_by: { type: String },
  gcs_path: { type: String },
  url: { type: String },
});

const ingredientSchema = new Schema({
  name: { type: String, default: "", maxlength: 120 },
  // Lowercased/trimmed name, so suggestions and "contains ingredient" filters ignore case.
  name_key: { type: String, default: "", maxlength: 120 },
  quantity: { type: String, default: "", maxlength: 20 },
  unit: { type: String, default: "", maxlength: 30 },
  note: { type: String, default: "", maxlength: 120 },
  section: { type: String, default: "", maxlength: 60 },
});

const stepSchema = new Schema({
  text: { type: String, default: "", maxlength: 2000 },
  timer_minutes: { type: Number, min: 0, max: 1440, default: null },
});

const methodSchema = new Schema({
  method: {
    type: String,
    enum: ["oven", "microwave", "air_fryer", "stovetop", "grill", "other"],
    default: "oven",
  },
  temp: { type: Number, min: 0, max: 1000, default: null },
  temp_unit: { type: String, enum: ["F", "C"], default: "F" },
  // Microwave power, "High", "Medium" etc.
  power: { type: String, default: "", maxlength: 30 },
  minutes_min: { type: Number, min: 0, max: 1440, default: null },
  minutes_max: { type: Number, min: 0, max: 1440, default: null },
  preheat: { type: Boolean, default: false },
  steps: { type: [String], default: [] },
});

// One item schema for everything. Fields that the category's layout doesn't show are
// kept, so moving an item to another category and back loses nothing.
const itemSchema = new Schema({
  book_id: { type: Schema.Types.ObjectId, ref: "XenKitchenBook", required: true },
  // Who added / last changed it, shown as "added by". The item belongs to the book, not to them.
  created_by: { type: String, default: null },
  updated_by: { type: String, default: null },
  title: { type: String, default: "", maxlength: 120 },
  description: { type: String, default: "", maxlength: 2000 },
  category_id: { type: Schema.Types.ObjectId, ref: "XenKitchenCategory", default: null },
  // Favorites are per person: each member stars things for themselves.
  favorited_by: { type: [String], default: [] },
  notes: { type: String, default: "", maxlength: 4000 },
  images: { type: [imageSchema], default: [] },

  servings: { type: Number, min: 0, max: 1000, default: null },
  prep_minutes: { type: Number, min: 0, max: 10000, default: null },
  cook_minutes: { type: Number, min: 0, max: 10000, default: null },
  ingredients: { type: [ingredientSchema], default: [] },
  steps: { type: [stepSchema], default: [] },

  brand: { type: String, default: "", maxlength: 80 },
  methods: { type: [methodSchema], default: [] },
  storage_note: { type: String, default: "", maxlength: 500 },
  // The web address a recipe was imported from (XenKitchen > New > Import from a web address), shown as a link.
  source_url: { type: String, default: "", maxlength: 2000 },

  share: {
    enabled: { type: Boolean, default: false },
    token: { type: String, default: undefined },
  },

  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

itemSchema.index({ book_id: 1, updated_at: -1 });
itemSchema.index({ book_id: 1, category_id: 1 });
itemSchema.index({ "share.token": 1 }, { unique: true, sparse: true });

itemSchema.pre("save", function (next) {
  this.updated_at = new Date();
  next();
});

export type XenKitchenBookAttrs = InferSchemaType<typeof bookSchema>;
export type XenKitchenCategoryAttrs = InferSchemaType<typeof categorySchema>;
export type XenKitchenItemAttrs = InferSchemaType<typeof itemSchema>;

const XenKitchenBook = mongoose.model("XenKitchenBook", bookSchema);
const XenKitchenCategory = mongoose.model("XenKitchenCategory", categorySchema);
const XenKitchenItem = mongoose.model("XenKitchenItem", itemSchema);

// A meal plan: a named calendar of meals and the people using it. It is separate from recipe books: it has its own
// people and its meals can come from any book. Everyone on it can do everything, except that only the owner (who made
// it) renames it; if the owner leaves, the person who has been on it longest becomes the owner. The plan is deleted
// when the last person leaves. `shopping` is the plan's one shopping list: the days being shopped for, the lines ticked as got (`have`),
// things typed in by hand (`extras`), and per person the XenNote they exported it to with what was put in it (which
// checklist item each line became, and its text then), so exporting again can add what is new without touching what
// was ticked, typed or removed by hand in the note.
const mealPlanSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: MEAL_PLAN_NAME_MAX },
  owner_id: { type: String, required: true },
  members: {
    type: [{ _id: false, user_id: { type: String, required: true }, added_at: { type: Date, default: Date.now } }],
  },
  shopping: {
    from: { type: String, default: null },
    to: { type: String, default: null },
    have: { type: [String], default: [] },
    extras: { type: [{ text: String, done: { type: Boolean, default: false }, added_by: String }], default: [] },
    exports: {
      type: [
        {
          _id: false,
          user_id: String,
          note_id: String,
          sent: { type: [{ _id: false, key: String, item_id: String, text: String }], default: [] },
        },
      ],
      default: [],
    },
  },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});
mealPlanSchema.index({ "members.user_id": 1 });
const XenKitchenMealPlan = mongoose.model("XenKitchenMealPlan", mealPlanSchema);

// A meal on a plan: a recipe planned for a day. `date` is a calendar day as written on the plan ("2026-03-04"), not a
// moment, so it never shifts with anyone's time zone. `servings` is how many the meal is for; null means "as the
// recipe is written". An entry whose recipe is deleted is dropped the next time the plan is read. A meal with no
// recipe ("Leftovers") has `text` and no `item_id`; it is on the plan but adds nothing to the shopping list. `slot`
// says when in the day, or "" for no particular time. `book_id` is only on entries from before plans were their own
// thing (a migration gives those a plan).
const planSchema = new Schema({
  plan_id: { type: Schema.Types.ObjectId, ref: "XenKitchenMealPlan" },
  book_id: { type: Schema.Types.ObjectId, ref: "XenKitchenBook" },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  item_id: { type: Schema.Types.ObjectId, ref: "XenKitchenItem", default: null },
  text: { type: String, default: "", maxlength: PLAN_TEXT_MAX },
  slot: { type: String, enum: PLAN_SLOTS, default: "" },
  servings: { type: Number, min: 0.25, max: 1000, default: null },
  created_by: { type: String },
  created_at: { type: Date, default: Date.now },
});
planSchema.index({ plan_id: 1, date: 1 });
planSchema.index({ item_id: 1 });

export type XenKitchenPlanAttrs = InferSchemaType<typeof planSchema>;
const XenKitchenPlan = mongoose.model("XenKitchenPlan", planSchema);

export { XenKitchenBook, XenKitchenCategory, XenKitchenItem, XenKitchenMealPlan, XenKitchenPlan };
