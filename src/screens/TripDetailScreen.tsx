import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useParams } from 'react-router-dom'
import { db } from '../lib/db'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'

export function TripDetailScreen() {
  const { tripId } = useParams<{ tripId: string }>()
  const trip = useLiveQuery(() => (tripId ? db.trips.get(tripId) : undefined), [tripId])
  const chipas = useLiveQuery(
    () => (tripId ? db.chipas.where('trip_id').equals(tripId).toArray() : []),
    [tripId],
  )

  if (trip === undefined) return null
  if (trip === null) return <div className="app-content">Trip not found.</div>

  const sorted = [...(chipas ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))

  return (
    <div className="app-content">
      <ScreenHeader
        title={trip.name}
        back
        action={
          <Link to={`/trips/${trip.id}/chipas/new`}>
            <PixelButton small>+ Chipa</PixelButton>
          </Link>
        }
      />
      {trip.description && <p style={{ color: 'var(--color-text-dim)' }}>{trip.description}</p>}

      {sorted.length === 0 && (
        <p style={{ color: 'var(--color-text-dim)' }}>No Chipas logged yet for this trip.</p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {sorted.map((chipa) => (
          <Link
            key={chipa.id}
            to={`/trips/${trip.id}/chipas/${chipa.id}`}
            style={{ textDecoration: 'none', color: 'inherit' }}
          >
            <ChipaSummaryCard chipaId={chipa.id} description={chipa.description} totalAmount={chipa.total_amount}
              currency={chipa.currency} status={chipa.status} />
          </Link>
        ))}
      </div>
    </div>
  )
}

function ChipaSummaryCard({
  chipaId,
  description,
  totalAmount,
  currency,
  status,
}: {
  chipaId: string
  description?: string
  totalAmount: number
  currency: string
  status: string
}) {
  const participants = useLiveQuery(
    () => db.chipa_participants.where('chipa_id').equals(chipaId).toArray(),
    [chipaId],
  )
  const forgivenCount = (participants ?? []).filter(
    (p) => p.override_type === 'let_off' || p.override_type === 'treat',
  ).length

  return (
    <div className="pixel-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2 style={{ marginBottom: 4 }}>{description || 'Untitled Chipa'}</h2>
        <span
          style={{
            fontFamily: 'var(--font-pixel)',
            fontSize: 9,
            color: status === 'split' ? 'var(--color-green)' : 'var(--color-yellow)',
          }}
        >
          {status.toUpperCase()}
        </span>
      </div>
      <p style={{ margin: 0, fontSize: 22 }}>
        {currency} {totalAmount.toFixed(2)}
      </p>
      {forgivenCount > 0 && (
        <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-teal)' }}>
          {forgivenCount} forgiven
        </p>
      )}
    </div>
  )
}
