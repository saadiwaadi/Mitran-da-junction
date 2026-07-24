// Client-side mirror of the list_item_average_ratings view
// (0013_lists.sql): AVG(rating) + COUNT(*) grouped by item_id.

export interface RatingSummary {
  averageRating: number | null
  ratingCount: number
}

export function computeAverageRating(ratings: number[]): RatingSummary {
  if (ratings.length === 0) return { averageRating: null, ratingCount: 0 }
  const sum = ratings.reduce((a, b) => a + b, 0)
  const average = Math.round((sum / ratings.length) * 100) / 100
  return { averageRating: average, ratingCount: ratings.length }
}
