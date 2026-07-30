import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { acceptSettlement, rejectSettlement, sweepExpiredSettlements, hasNoPendingSettlementsBetween } from '../services/settlements'
import { getTripActiveStatus } from '../services/trips'
import { runAction } from '../lib/runAction'
import { confirmAction } from '../lib/confirm'
import { playActionBlip, playLevelUpChime } from '../lib/sound'
import { hoursUntil } from '../lib/time'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import type { Settlement } from '../types/db'
import '../styles/dashboard.css'

export function DashboardScreen() {
  const { currentUser, activeGroupId } = useAuth()
  const navigate = useNavigate()

  const [leaderboardTab, setLeaderboardTab] = useState<'paid' | 'owes' | 'fastest'>('paid')
  const [showAllTransactions, setShowAllTransactions] = useState(false)

  useEffect(() => {
    sweepExpiredSettlements().catch((err) => console.error('Failed to sweep expired settlements:', err))
  }, [])

  const members = useLiveQuery(() => db.profiles.toArray(), []) ?? []
  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Unknown'

  // 1. Balance Summary calculation
  const rawBalances = useLiveQuery(async () => {
    if (!currentUser || !activeGroupId) return []
    const relations = await db.group_members.where('group_id').equals(activeGroupId).toArray()
    const memberIds = new Set(relations.map((r) => r.user_id))

    const settlements = await db.settlements
      .where('status')
      .anyOf('accepted', 'auto_accepted')
      .toArray()

    const totals = new Map<string, number>()
    for (const s of settlements) {
      if (!memberIds.has(s.debtor_id) || !memberIds.has(s.creditor_id)) continue
      if (s.debtor_id === currentUser.id) {
        totals.set(s.creditor_id, (totals.get(s.creditor_id) || 0) - s.amount)
      } else if (s.creditor_id === currentUser.id) {
        totals.set(s.debtor_id, (totals.get(s.debtor_id) || 0) + s.amount)
      }
    }

    return [...totals.entries()]
      .map(([member_id, net]) => ({ member_id, net }))
      .filter((b) => Math.abs(b.net) >= 0.01)
  }, [currentUser, activeGroupId]) ?? []

  // 2. Active Trip calculation
  const activeTripData = useLiveQuery(async () => {
    if (!activeGroupId) return null
    const trips = await db.trips.where('group_id').equals(activeGroupId).toArray()
    if (trips.length === 0) return null
    const sorted = trips.sort((a, b) => b.created_at.localeCompare(a.created_at))
    const trip = sorted[0]

    const status = getTripActiveStatus(trip)
    return { trip, ...status }
  }, [activeGroupId])

  // 3. Attention Section
  const pendingSettlements = useLiveQuery(async () => {
    if (!currentUser || !activeGroupId) return { incoming: [], outgoing: [] }
    const relations = await db.group_members.where('group_id').equals(activeGroupId).toArray()
    const memberIds = new Set(relations.map((r) => r.user_id))

    const settlements = await db.settlements.where('status').equals('pending').toArray()
    const incoming = settlements.filter((s) => s.creditor_id === currentUser.id && memberIds.has(s.debtor_id))
    const outgoing = settlements.filter((s) => s.debtor_id === currentUser.id && memberIds.has(s.creditor_id))
    return { incoming, outgoing }
  }, [currentUser, activeGroupId])

  // 4. Trips (filtered by group)
  const trips = useLiveQuery(async () => {
    if (!activeGroupId) return []
    return db.trips.where('group_id').equals(activeGroupId).toArray()
  }, [activeGroupId]) ?? []
  const tripNameOf = (id: string) => trips.find((t) => t.id === id)?.name ?? 'Unknown Trip'

  // 5. Recent Kharchas (filtered by group)
  const recentKharchas = useLiveQuery(async () => {
    if (!activeGroupId) return []
    const kharchas = await db.kharchas.where('group_id').equals(activeGroupId).toArray()
    const sorted = kharchas.sort((a, b) => b.created_at.localeCompare(a.created_at))
    const sliced = showAllTransactions ? sorted : sorted.slice(0, 5)

    const result = []
    for (const k of sliced) {
      const payers = await db.kharcha_payers.where('kharcha_id').equals(k.id).toArray()
      result.push({
        ...k,
        payers,
      })
    }
    return result
  }, [activeGroupId, showAllTransactions]) ?? []

  // 6. Streaks
  const activeStreak = useLiveQuery(async () => {
    if (!currentUser || !activeGroupId) return 0
    const userKharchas = (await db.kharchas.where('group_id').equals(activeGroupId).toArray())
      .filter((k) => k.created_by === currentUser.id)
    
    const categories = await db.list_categories.where('group_id').equals(activeGroupId).toArray()
    const categoryIds = categories.map((c) => c.id)
    
    let filteredListItems: any[] = []
    if (categoryIds.length > 0) {
      const branches = await db.list_branches.where('category_id').anyOf(categoryIds).toArray()
      const branchIds = branches.map((b) => b.id)
      if (branchIds.length > 0) {
        const userListItems = await db.list_items.where('created_by').equals(currentUser.id).toArray()
        filteredListItems = userListItems.filter((item) => branchIds.includes(item.branch_id))
      }
    }

    const dates = new Set<string>()
    for (const k of userKharchas) {
      if (k.created_at) dates.add(k.created_at.split('T')[0])
    }
    for (const item of filteredListItems) {
      if (item.created_at) dates.add(item.created_at.split('T')[0])
    }

    if (dates.size === 0) return 0
    const sortedDates = [...dates].sort((a, b) => b.localeCompare(a))

    const todayStr = new Date().toISOString().split('T')[0]
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const yesterdayStr = yesterday.toISOString().split('T')[0]

    if (sortedDates[0] !== todayStr && sortedDates[0] !== yesterdayStr) {
      return 0
    }

    let streak = 0
    let currentCheck = new Date(sortedDates[0])
    for (let i = 0; i < 365; i++) {
      const checkStr = currentCheck.toISOString().split('T')[0]
      if (dates.has(checkStr)) {
        streak++
        currentCheck.setDate(currentCheck.getDate() - 1)
      } else {
        break
      }
    }
    return streak
  }, [currentUser, activeGroupId]) ?? 0

  const onTimeStreak = useLiveQuery(async () => {
    if (!currentUser || !activeGroupId) return 0
    const relations = await db.group_members.where('group_id').equals(activeGroupId).toArray()
    const memberIds = relations.map((r) => r.user_id)
    if (memberIds.length === 0) return 0

    const allSettlements = await db.settlements.where('status').anyOf('accepted', 'auto_accepted').toArray()
    const groupSettlements = allSettlements.filter((s) => memberIds.includes(s.debtor_id) && memberIds.includes(s.creditor_id))

    const sorted = groupSettlements.sort((a, b) => {
      const aTime = a.resolved_at || a.created_at
      const bTime = b.resolved_at || b.created_at
      return bTime.localeCompare(aTime)
    })

    let streak = 0
    for (const s of sorted) {
      const resolved = s.resolved_at ? new Date(s.resolved_at) : null
      const deadline = s.deadline_at ? new Date(s.deadline_at) : null
      if (resolved && deadline && resolved <= deadline) {
        streak++
      } else if (s.status === 'auto_accepted') {
        break
      } else {
        break
      }
    }
    return streak
  }, [currentUser, activeGroupId]) ?? 0

  // 7. Leaderboards
  const leaderboardData = useLiveQuery(async () => {
    if (!activeGroupId) return { paidMost: [], owesMost: [], settlesFastest: [] }
    const relations = await db.group_members.where('group_id').equals(activeGroupId).toArray()
    const memberIds = relations.map((r) => r.user_id)
    if (memberIds.length === 0) return { paidMost: [], owesMost: [], settlesFastest: [] }
    const profiles = await db.profiles.where('id').anyOf(memberIds).toArray()

    const kharchas = await db.kharchas.where('group_id').equals(activeGroupId).toArray()
    const paidMap = new Map<string, number>()
    for (const k of kharchas) {
      const payers = await db.kharcha_payers.where('kharcha_id').equals(k.id).toArray()
      if (payers.length === 0) continue
      const share = k.total_amount / payers.length
      for (const p of payers) {
        paidMap.set(p.member_id, (paidMap.get(p.member_id) || 0) + share)
      }
    }
    const paidMostList = profiles.map((m) => ({
      name: m.display_name,
      value: paidMap.get(m.id) || 0,
    })).sort((a, b) => b.value - a.value)

    const allSettlements = await db.settlements.where('status').anyOf('accepted', 'auto_accepted').toArray()
    const groupSettlements = allSettlements.filter((s) => memberIds.includes(s.debtor_id) && memberIds.includes(s.creditor_id))

    const owesMap = new Map<string, number>()
    for (const s of groupSettlements) {
      owesMap.set(s.debtor_id, (owesMap.get(s.debtor_id) || 0) - s.amount)
      owesMap.set(s.creditor_id, (owesMap.get(s.creditor_id) || 0) + s.amount)
    }
    const owesMostList = profiles.map((m) => ({
      name: m.display_name,
      value: owesMap.get(m.id) || 0,
    }))
    .filter((item) => item.value < -0.01)
    .map((item) => ({ name: item.name, value: Math.abs(item.value) }))
    .sort((a, b) => b.value - a.value)

    const settlesFastestList = []
    for (const m of profiles) {
      const userSettled = groupSettlements.filter((s) => s.debtor_id === m.id && s.resolved_at)
      if (userSettled.length === 0) continue
      let totalHours = 0
      for (const s of userSettled) {
        const created = new Date(s.created_at).getTime()
        const resolved = new Date(s.resolved_at!).getTime()
        totalHours += (resolved - created) / (1000 * 60 * 60)
      }
      const avgHours = totalHours / userSettled.length
      settlesFastestList.push({
        name: m.display_name,
        value: avgHours,
      })
    }
    settlesFastestList.sort((a, b) => a.value - b.value)

    return {
      paidMost: paidMostList,
      owesMost: owesMostList,
      settlesFastest: settlesFastestList,
    }
  }, [activeGroupId]) ?? { paidMost: [], owesMost: [], settlesFastest: [] }

  // 8. Category Spend Breakdown
  const categorySpendBreakdown = useLiveQuery(async () => {
    if (!activeGroupId) return []
    const categories = await db.list_categories.where('group_id').equals(activeGroupId).toArray()
    const categoryIds = categories.map((c) => c.id)
    if (categoryIds.length === 0) return []
    const branches = await db.list_branches.where('category_id').anyOf(categoryIds).toArray()
    const branchIds = branches.map((b) => b.id)
    if (branchIds.length === 0) return []
    const listItems = await db.list_items.where('branch_id').anyOf(branchIds).toArray()
    const kharchas = await db.kharchas.where('group_id').equals(activeGroupId).toArray()

    const spendMap = new Map<string, number>()
    let uncategorizedTotal = 0

    for (const k of kharchas) {
      const descLower = (k.description || '').toLowerCase().trim()
      let matchedCategoryName: string | null = null

      if (descLower) {
        for (const item of listItems) {
          const itemNameLower = item.name.toLowerCase().trim()
          if (descLower.includes(itemNameLower) || itemNameLower.includes(descLower)) {
            const branch = branches.find((b) => b.id === item.branch_id)
            if (branch) {
              const cat = categories.find((c) => c.id === branch.category_id)
              if (cat) {
                matchedCategoryName = cat.name
                break
              }
            }
          }
        }
      }

      if (matchedCategoryName) {
        spendMap.set(matchedCategoryName, (spendMap.get(matchedCategoryName) || 0) + k.total_amount)
      } else {
        let catMatch = false
        for (const cat of categories) {
          if (descLower.includes(cat.name.toLowerCase().trim())) {
            spendMap.set(cat.name, (spendMap.get(cat.name) || 0) + k.total_amount)
            catMatch = true
            break
          }
        }
        if (!catMatch) {
          uncategorizedTotal += k.total_amount
        }
      }
    }

    const result = [...spendMap.entries()].map(([name, amount]) => ({ name, amount }))
    if (uncategorizedTotal > 0) {
      result.push({ name: 'Uncategorized', amount: uncategorizedTotal })
    }
    return result.sort((a, b) => b.amount - a.amount)
  }, [activeGroupId]) ?? []

  // 9. Trip Statistics
  const tripStats = useLiveQuery(async () => {
    if (!activeGroupId) return { totalTrips: 0, lastTripSpend: 0, avgTripSpend: 0 }
    const trips = await db.trips.where('group_id').equals(activeGroupId).toArray()
    if (trips.length === 0) return { totalTrips: 0, lastTripSpend: 0, avgTripSpend: 0 }

    const sortedTrips = trips.sort((a, b) => b.created_at.localeCompare(a.created_at))
    const latestTrip = sortedTrips[0]

    const kharchas = await db.kharchas.where('group_id').equals(activeGroupId).toArray()

    const lastTripKharchas = kharchas.filter((k) => k.trip_id === latestTrip.id)
    const lastTripSpend = lastTripKharchas.reduce((sum, k) => sum + k.total_amount, 0)

    const totalSpend = kharchas.reduce((sum, k) => sum + k.total_amount, 0)
    const avgTripSpend = totalSpend / trips.length

    return {
      totalTrips: trips.length,
      lastTripSpend,
      avgTripSpend,
    }
  }, [activeGroupId]) ?? { totalTrips: 0, lastTripSpend: 0, avgTripSpend: 0 }

  // 10. Sparkline Data (daily cumulative spend last 10 days)
  const sparklineData = useLiveQuery(async () => {
    if (!activeGroupId) return []
    const kharchas = await db.kharchas.where('group_id').equals(activeGroupId).toArray()
    if (kharchas.length === 0) return []

    const sorted = kharchas.sort((a, b) => a.created_at.localeCompare(b.created_at))

    const dateMap = new Map<string, number>()
    for (const k of sorted) {
      const dateStr = k.created_at.split('T')[0]
      dateMap.set(dateStr, (dateMap.get(dateStr) || 0) + k.total_amount)
    }

    const dailySpends = [...dateMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([_, amount]) => amount)

    return dailySpends.slice(-10)
  }, [activeGroupId]) ?? []

  if (!currentUser) return null
  if (!activeGroupId) {
    return (
      <div className="app-content" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', textAlign: 'center' }}>
        <ScreenHeader title="DASHBOARD" />
        <div className="pixel-panel" style={{ padding: 24, maxWidth: 400 }}>
          <p style={{ fontFamily: 'var(--font-pixel)', fontSize: 12, color: 'var(--color-text-dim)', lineHeight: '1.6' }}>
            NO CLAN ACTIVE.
          </p>
          <p style={{ fontSize: 14, color: 'var(--color-text-dim)', margin: '12px 0 20px 0' }}>
            Choose or create a group in Settings (SELECT) or click below to manage groups.
          </p>
          <PixelButton block onClick={() => navigate('/groups')}>Manage Groups</PixelButton>
        </div>
      </div>
    )
  }

  const hasAttentionItems = (pendingSettlements?.incoming.length ?? 0) > 0 || (pendingSettlements?.outgoing.length ?? 0) > 0

  return (
    <div className="app-content">
      <ScreenHeader title="DASHBOARD" />

      <div className="dashboard-grid">
        {/* Widget 1: Balance Summary */}
        <div className="pixel-panel dashboard-widget">
          <h2>💰 BALANCE</h2>
          {rawBalances.length === 0 ? (
            <p style={{ color: 'var(--color-green)' }}>You are all clear! 🌟</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {rawBalances.map((b) => {
                const isCredit = b.net > 0
                return (
                  <div key={b.member_id} className="balance-item">
                    <div>
                      <span className={`balance-direction ${isCredit ? 'balance-direction--credit' : 'balance-direction--debt'}`}>
                        {isCredit ? '←' : '→'}
                      </span>
                      <span>{nameOf(b.member_id)}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 18 }}>
                        PKR {Math.abs(b.net).toFixed(2)}
                      </span>
                      <PixelButton small onClick={() => navigate('/settlements')}>
                        Settle
                      </PixelButton>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Widget 2: Active Trip Card */}
        <div className="pixel-panel dashboard-widget">
          <h2>🎒 TRIP STATUS</h2>
          {!activeTripData ? (
            <div>
              <p style={{ color: 'var(--color-text-dim)' }}>No trips logged yet.</p>
              <Link to="/trips">
                <PixelButton small block>Go to Trips</PixelButton>
              </Link>
            </div>
          ) : activeTripData.isActive ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: 20 }}>{activeTripData.trip.name}</strong>
                <span className="on-tour-badge">ON TOUR</span>
              </div>
              <p style={{ margin: '0 0 12px 0', color: 'var(--color-teal)' }}>
                {activeTripData.daysLeft} days remaining
              </p>
              <Link to={`/trips/${activeTripData.trip.id}/kharchas/new`}>
                <PixelButton small block variant="yellow">
                  + Log Kharcha
                </PixelButton>
              </Link>
            </div>
          ) : (
            <div>
              <p style={{ color: 'var(--color-text-dim)', margin: '0 0 12px 0' }}>
                No active trip. (Last trip: {activeTripData.trip.name})
              </p>
              <Link to="/trips">
                <PixelButton small block>View All Trips</PixelButton>
              </Link>
            </div>
          )}
        </div>

        {/* Widget 3: Streaks */}
        <div className="pixel-panel dashboard-widget">
          <h2>🔥 STREAKS</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 14 }}>Active Streak:</span>
              <strong style={{ fontSize: 18, color: 'var(--color-teal)' }}>
                {activeStreak} {activeStreak === 1 ? 'day' : 'days'} 🔥
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 14 }}>On-Time Settlement:</span>
              <strong style={{ fontSize: 18, color: 'var(--color-yellow)' }}>
                {onTimeStreak} streak ⚡
              </strong>
            </div>
          </div>
        </div>

        {/* Widget 4: Leaderboards */}
        <div className="pixel-panel dashboard-widget">
          <h2>🏆 LEADERBOARD</h2>
          <div className="leaderboard-tabs" style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
            <PixelButton
              small
              variant={leaderboardTab === 'paid' ? 'teal' : 'ghost'}
              onClick={() => setLeaderboardTab('paid')}
              style={{ flex: 1, fontSize: 8 }}
            >
              PAID MOST
            </PixelButton>
            <PixelButton
              small
              variant={leaderboardTab === 'owes' ? 'teal' : 'ghost'}
              onClick={() => setLeaderboardTab('owes')}
              style={{ flex: 1, fontSize: 8 }}
            >
              OWES MOST
            </PixelButton>
            <PixelButton
              small
              variant={leaderboardTab === 'fastest' ? 'teal' : 'ghost'}
              onClick={() => setLeaderboardTab('fastest')}
              style={{ flex: 1, fontSize: 8 }}
            >
              FASTEST
            </PixelButton>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {leaderboardTab === 'paid' && (
              leaderboardData.paidMost.length === 0 ? (
                <p style={{ color: 'var(--color-text-dim)' }}>No records yet.</p>
              ) : (
                leaderboardData.paidMost.map((m, idx) => (
                  <div key={m.name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                    <span>{idx + 1}. {m.name}</span>
                    <strong style={{ color: 'var(--color-teal)' }}>PKR {m.value.toFixed(0)}</strong>
                  </div>
                ))
              )
            )}

            {leaderboardTab === 'owes' && (
              leaderboardData.owesMost.length === 0 ? (
                <p style={{ color: 'var(--color-text-dim)' }}>Nobody owes money. 🎉</p>
              ) : (
                leaderboardData.owesMost.map((m, idx) => (
                  <div key={m.name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                    <span>{idx + 1}. {m.name}</span>
                    <strong style={{ color: 'var(--color-red)' }}>PKR {m.value.toFixed(0)}</strong>
                  </div>
                ))
              )
            )}

            {leaderboardTab === 'fastest' && (
              leaderboardData.settlesFastest.length === 0 ? (
                <p style={{ color: 'var(--color-text-dim)' }}>No settlements logged.</p>
              ) : (
                leaderboardData.settlesFastest.map((m, idx) => (
                  <div key={m.name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                    <span>{idx + 1}. {m.name}</span>
                    <strong style={{ color: 'var(--color-yellow)' }}>{m.value.toFixed(1)} hrs</strong>
                  </div>
                ))
              )
            )}
          </div>
        </div>

        {/* Widget 5: Category Spend Breakdown */}
        <div className="pixel-panel dashboard-widget">
          <h2>📊 CATEGORY SPEND</h2>
          {categorySpendBreakdown.length === 0 ? (
            <p style={{ color: 'var(--color-text-dim)' }}>No categorized spend yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(() => {
                const total = categorySpendBreakdown.reduce((sum, item) => sum + item.amount, 0)
                return categorySpendBreakdown.map((item) => {
                  const pct = total > 0 ? (item.amount / total) * 100 : 0
                  return (
                    <div key={item.name} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                        <span>{item.name}</span>
                        <strong>PKR {item.amount.toFixed(0)} ({pct.toFixed(0)}%)</strong>
                      </div>
                      <div style={{ width: '100%', height: 10, background: 'var(--color-bg-inset)', border: '2px solid var(--color-border-soft)', position: 'relative' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--color-teal)' }} />
                      </div>
                    </div>
                  )
                })
              })()}
            </div>
          )}
        </div>

        {/* Widget 6: Trip Stats */}
        <div className="pixel-panel dashboard-widget">
          <h2>📈 TRIP STATISTICS</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="pixel-panel pixel-panel--raised" style={{ padding: 10 }}>
              <span style={{ fontSize: 10, color: 'var(--color-text-dim)' }}>TOTAL TRIPS</span>
              <strong style={{ display: 'block', fontSize: 24, marginTop: 4 }}>{tripStats.totalTrips}</strong>
            </div>
            <div className="pixel-panel pixel-panel--raised" style={{ padding: 10 }}>
              <span style={{ fontSize: 10, color: 'var(--color-text-dim)' }}>AVG / TRIP</span>
              <strong style={{ display: 'block', fontSize: 16, marginTop: 4 }}>PKR {tripStats.avgTripSpend.toFixed(0)}</strong>
            </div>
            <div className="pixel-panel pixel-panel--raised" style={{ padding: 10, gridColumn: 'span 2' }}>
              <span style={{ fontSize: 10, color: 'var(--color-text-dim)' }}>LATEST TRIP TOTAL SPEND</span>
              <strong style={{ display: 'block', fontSize: 20, marginTop: 4, color: 'var(--color-yellow)' }}>PKR {tripStats.lastTripSpend.toFixed(0)}</strong>
            </div>
          </div>
        </div>

        {/* Widget 7: Attention Section */}
        <div className="pixel-panel dashboard-widget" style={{ gridColumn: '1 / -1' }}>
          <h2>⚠️ ATTENTION REQUIRED</h2>
          {!hasAttentionItems ? (
            <p style={{ color: 'var(--color-text-dim)' }}>No items require your attention.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {pendingSettlements?.incoming.map((s) => (
                <PendingIncomingCard
                  key={s.id}
                  settlement={s}
                  debtorName={nameOf(s.debtor_id)}
                  onResolve={() => {}}
                />
              ))}
              {pendingSettlements?.outgoing.map((s) => (
                <PendingOutgoingCard
                  key={s.id}
                  settlement={s}
                  creditorName={nameOf(s.creditor_id)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Widget 8: Recent Kharchas */}
        <div className="pixel-panel dashboard-widget" style={{ gridColumn: '1 / -1' }}>
          <h2>🕒 RECENT TRANSACTIONS</h2>
          
          {sparklineData.length > 1 && (
            <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, color: 'var(--color-text-dim)' }}>Spend Trend (Last 10 active days):</span>
              <svg viewBox="0 0 100 25" style={{ width: '100%', height: 40, background: 'var(--color-bg-inset)', border: '2px solid var(--color-border-soft)', padding: 4, boxSizing: 'border-box' }}>
                <polyline
                  fill="none"
                  stroke="var(--color-teal)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={(() => {
                    const max = Math.max(...sparklineData)
                    const min = Math.min(...sparklineData)
                    const range = max - min || 1
                    return sparklineData.map((val, idx) => {
                      const x = (idx / (sparklineData.length - 1)) * 100
                      const y = 25 - ((val - min) / range) * 20 - 2
                      return `${x},${y}`
                    }).join(' ')
                  })()}
                />
              </svg>
            </div>
          )}

          {recentKharchas.length === 0 ? (
            <p style={{ color: 'var(--color-text-dim)' }}>No Kharchas logged yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentKharchas.map((kharcha) => (
                <Link
                  key={kharcha.id}
                  to={`/trips/${kharcha.trip_id}/kharchas/${kharcha.id}`}
                  className="recent-kharcha-item"
                >
                  <div className="pixel-panel pixel-panel--raised recent-kharcha-card" style={{ padding: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <strong style={{ fontSize: 16 }}>{kharcha.description || 'Untitled Kharcha'}</strong>
                      <span style={{ fontSize: 16 }}>
                        {kharcha.currency} {kharcha.total_amount.toFixed(2)}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-text-dim)', marginTop: 4 }}>
                      <span>Trip: {tripNameOf(kharcha.trip_id)}</span>
                      <span>Paid by: {kharcha.payers.map(p => nameOf(p.member_id)).join(', ') || 'Nobody'}</span>
                    </div>
                  </div>
                </Link>
              ))}

              <PixelButton small variant="ghost" onClick={() => setShowAllTransactions(v => !v)}>
                {showAllTransactions ? 'View Less' : 'View More'}
              </PixelButton>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function PendingIncomingCard({
  settlement,
  debtorName,
  onResolve,
}: {
  settlement: Settlement
  debtorName: string
  onResolve: () => void
}) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleAccept() {
    const ok = await confirmAction(`Confirm you received ${settlement.amount.toFixed(2)} from ${debtorName}?`, {
      confirmLabel: 'Yes, received',
      danger: false,
    })
    if (!ok) return
    setBusy(true)
    try {
      await runAction(() => acceptSettlement(settlement.id), {
        successMessage: 'Settlement accepted.',
        errorMessage: "Couldn't accept this settlement. Try again.",
      })
      const cleared = await hasNoPendingSettlementsBetween(settlement.debtor_id, settlement.creditor_id)
      if (cleared) playLevelUpChime()
      else playActionBlip()
      onResolve()
    } catch {
      // handled by runAction's toast
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmReject() {
    setBusy(true)
    try {
      await runAction(() => rejectSettlement(settlement.id, reason.trim() || undefined), {
        successMessage: 'Settlement rejected.',
        errorMessage: "Couldn't reject this settlement. Try again.",
      })
      onResolve()
    } catch {
      return
    } finally {
      setBusy(false)
    }
    setRejecting(false)
    setReason('')
  }

  return (
    <div className="attention-item" style={{ padding: '8px 0' }}>
      <p style={{ margin: 0 }}>
        Confirm received <strong style={{ color: 'var(--color-green)' }}>PKR {settlement.amount.toFixed(2)}</strong> from <strong>{debtorName}</strong>?
      </p>
      <p style={{ fontSize: 13, color: 'var(--color-text-dim)', margin: '2px 0 6px' }}>
        {hoursUntil(settlement.deadline_at)} left before auto-accept
      </p>
      {!rejecting ? (
        <div style={{ display: 'flex', gap: 8 }}>
          <PixelButton small variant="green" onClick={handleAccept} disabled={busy}>
            Accept
          </PixelButton>
          <PixelButton small variant="red" onClick={() => setRejecting(true)} disabled={busy}>
            Reject
          </PixelButton>
        </div>
      ) : (
        <div style={{ marginTop: 6 }}>
          <PixelTextField
            value={reason}
            onChange={setReason}
            placeholder="Why? (optional)"
            maxLength={100}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <PixelButton small variant="ghost" onClick={() => setRejecting(false)} disabled={busy}>
              Cancel
            </PixelButton>
            <PixelButton small variant="red" onClick={handleConfirmReject} disabled={busy}>
              {busy ? 'Rejecting...' : 'Confirm Reject'}
            </PixelButton>
          </div>
        </div>
      )}
    </div>
  )
}

function PendingOutgoingCard({
  settlement,
  creditorName,
}: {
  settlement: Settlement
  creditorName: string
}) {
  return (
    <div className="attention-item" style={{ padding: '8px 0' }}>
      <p style={{ margin: 0 }}>
        You owe <strong style={{ color: 'var(--color-yellow)' }}>PKR {settlement.amount.toFixed(2)}</strong> to <strong>{creditorName}</strong>
      </p>
      <p style={{ fontSize: 13, color: 'var(--color-text-dim)', margin: '2px 0' }}>
        Deadline: {hoursUntil(settlement.deadline_at)}
      </p>
    </div>
  )
}
