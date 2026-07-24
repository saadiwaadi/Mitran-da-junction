import { describe, it, expect } from 'vitest'
import { computeAverageRating } from './listRatings'

describe('computeAverageRating', () => {
  it('returns null average and 0 count with no ratings', () => {
    expect(computeAverageRating([])).toEqual({ averageRating: null, ratingCount: 0 })
  })

  it('averages a single rating', () => {
    expect(computeAverageRating([7])).toEqual({ averageRating: 7, ratingCount: 1 })
  })

  it('averages multiple ratings', () => {
    expect(computeAverageRating([8, 6, 7])).toEqual({ averageRating: 7, ratingCount: 3 })
  })

  it('rounds to 2 decimal places', () => {
    // 8 + 7 + 7 = 22 / 3 = 7.333...
    expect(computeAverageRating([8, 7, 7])).toEqual({ averageRating: 7.33, ratingCount: 3 })
  })

  it('handles the full 1-8 rating range', () => {
    expect(computeAverageRating([1, 8])).toEqual({ averageRating: 4.5, ratingCount: 2 })
  })
})
