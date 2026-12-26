import type { Connection } from "mongoose";

// Meal plans became their own thing with their own people, instead of one plan per recipe book. Each book that has
// planned meals gets a plan named after it, with the book's people on it and the book's owner as the plan's owner,
// and its meals move onto that plan. Meals keep their `book_id`, which is what `down` goes by.

export async function up(connection: Connection): Promise<void> {
  const db = connection.db!;
  const meals = db.collection("xenkitchenplans");
  const plans = db.collection("xenkitchenmealplans");
  const books = db.collection("xenkitchenbooks");

  const bookIds = await meals.distinct("book_id", { plan_id: { $exists: false }, book_id: { $ne: null } });
  for (const bookId of bookIds) {
    const book = await books.findOne({ _id: bookId }, { projection: { name: 1, members: 1 } });
    const people: Array<{ user_id: string; role?: string }> = book?.members ?? [];
    if (!book || people.length === 0) {
      // The book is gone, so nobody could see these meals any more.
      await meals.deleteMany({ book_id: bookId, plan_id: { $exists: false } });
      continue;
    }
    // A plan made for this book by a run that stopped half way is used again.
    const made = await plans.findOne({ from_book_id: bookId }, { projection: { _id: 1 } });
    const now = new Date();
    const planId =
      made?._id ??
      (
        await plans.insertOne({
          name: String(book.name || "Meal plan").slice(0, 60),
          owner_id: (people.find((m) => m.role === "owner") ?? people[0]).user_id,
          members: people.map((m) => ({ user_id: m.user_id, added_at: now })),
          shopping: { from: null, to: null, have: [], extras: [], exports: [] },
          from_book_id: bookId,
          created_at: now,
          updated_at: now,
        })
      ).insertedId;
    await meals.updateMany({ book_id: bookId, plan_id: { $exists: false } }, { $set: { plan_id: planId } });
  }
}

export async function down(connection: Connection): Promise<void> {
  const db = connection.db!;
  // Meals planned from a book go back to being that book's plan. Meals added since, on plans that belong to no book,
  // have nowhere to go back to and are left as they are (the older code does not read them).
  await db.collection("xenkitchenplans").updateMany({ book_id: { $ne: null } }, { $unset: { plan_id: "" } });
  await db.collection("xenkitchenmealplans").deleteMany({ from_book_id: { $exists: true } });
}
