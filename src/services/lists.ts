import { db, newId, nowIso } from '../lib/db'
import { notify } from '../lib/notify'
import { computeAverageRating, type RatingSummary } from '../lib/listRatings'
import type { ListBranch, ListBranchMode, ListCategory, ListItem, ListItemRating } from '../types/db'

// Fully dynamic 3-layer system — Category -> Branch (archive|wishlist) ->
// Item. Nothing here special-cases "Places" or "Movies"; those fall out of
// a user creating a category with that name, same as any other.

export async function createListCategory(input: {
  group_id: string
  name: string
  created_by: string
  member_ids: string[]
}): Promise<ListCategory> {
  const trimmed = input.name.trim()
  if (!trimmed) throw new Error('Give the category a name.')
  const category: ListCategory = {
    id: newId(),
    group_id: input.group_id,
    name: trimmed,
    created_by: input.created_by,
    created_at: nowIso(),
  }

  await db.transaction('rw', [db.list_categories, db.list_category_members], async () => {
    await db.list_categories.add(category)
    for (const memberId of input.member_ids) {
      await db.list_category_members.add({
        category_id: category.id,
        user_id: memberId,
        created_at: nowIso(),
      })
    }
  })

  notify.saving()
  return category
}

export async function listCategories(groupId: string): Promise<ListCategory[]> {
  const rows = await db.list_categories.where('group_id').equals(groupId).toArray()
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

export async function listCategoryMembers(categoryId: string): Promise<string[]> {
  const relations = await db.list_category_members.where('category_id').equals(categoryId).toArray()
  return relations.map((r) => r.user_id)
}

export async function getListCategory(id: string): Promise<ListCategory | undefined> {
  return db.list_categories.get(id)
}

export async function createListBranch(input: {
  category_id: string
  name: string
  mode: ListBranchMode
  created_by: string
}): Promise<ListBranch> {
  const trimmed = input.name.trim()
  if (!trimmed) throw new Error('Give the branch a name.')
  const branch: ListBranch = { id: newId(), category_id: input.category_id, name: trimmed, mode: input.mode, created_by: input.created_by }
  await db.list_branches.add(branch)
  notify.saving()
  return branch
}

export async function listBranchesForCategory(categoryId: string): Promise<ListBranch[]> {
  const rows = await db.list_branches.where('category_id').equals(categoryId).toArray()
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

export async function getListBranch(id: string): Promise<ListBranch | undefined> {
  return db.list_branches.get(id)
}

export async function createListItem(input: {
  branch_id: string
  name: string
  notes?: string
  trip_id?: string
  created_by: string
}): Promise<ListItem> {
  const trimmed = input.name.trim()
  if (!trimmed) throw new Error('Give the item a name.')
  const item: ListItem = {
    id: newId(),
    branch_id: input.branch_id,
    name: trimmed,
    notes: input.notes?.trim() || undefined,
    trip_id: input.trip_id,
    created_by: input.created_by,
    created_at: nowIso(),
  }
  await db.list_items.add(item)
  notify.saving()
  return item
}

export async function listItemsForBranch(branchId: string): Promise<ListItem[]> {
  const rows = await db.list_items.where('branch_id').equals(branchId).toArray()
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

/** Archive-mode only: 1-8 rating + optional review, upserted per (item, member). */
export async function rateListItem(itemId: string, memberId: string, rating: number, reviewText?: string): Promise<void> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 8) {
    throw new Error('Rating must be a whole number from 1 to 8.')
  }
  const existing = await db.list_item_ratings.where('[item_id+member_id]').equals([itemId, memberId]).first()
  if (existing) {
    await db.list_item_ratings.update(existing.id, { rating, review_text: reviewText?.trim() || undefined })
  } else {
    await db.list_item_ratings.add({
      id: newId(),
      item_id: itemId,
      member_id: memberId,
      rating,
      review_text: reviewText?.trim() || undefined,
      created_at: nowIso(),
    })
  }
  notify.saving()
}

export async function listRatingsForItem(itemId: string): Promise<ListItemRating[]> {
  return db.list_item_ratings.where('item_id').equals(itemId).toArray()
}

export async function getItemRatingSummary(itemId: string): Promise<RatingSummary> {
  const ratings = await listRatingsForItem(itemId)
  return computeAverageRating(ratings.map((r) => r.rating))
}
