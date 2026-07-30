import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import {
  createAddMemberPetition,
  createTripSuggestion,
  listAddMemberPetitions,
  listTripSuggestions,
  listPetitionsForGroup,
} from '../services/petitions'
import {
  createMoneyBackPetition,
  listMoneyBackPetitionsForUser,
  sweepClanVoteDeadlines,
  sweepMoneyBackDeadlines,
} from '../services/moneyBack'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import { PixelNumberField } from '../components/PixelNumberField'
import { FieldError } from '../components/FieldError'
import { inputStyle, labelStyle } from '../styles/formStyles'

type Tab = 'trip_suggestion' | 'add_member' | 'money_back' | 'group_proposals'

const TAB_LABEL: Record<Tab, string> = {
  trip_suggestion: 'Trip Ideas',
  add_member: 'Add Member',
  money_back: 'Money Back',
  group_proposals: 'Group Votes',
}

export function PetitionsHomeScreen() {
  const [tab, setTab] = useState<Tab>('trip_suggestion')
  const { activeGroupId } = useAuth()

  return (
    <div className="app-content">
      <ScreenHeader title="Petitions" />

      <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
        {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
          <PixelButton key={t} small variant={tab === t ? 'teal' : 'ghost'} onClick={() => setTab(t)}>
            {TAB_LABEL[t]}
          </PixelButton>
        ))}
      </div>

      {!activeGroupId && (
        <div className="pixel-panel" style={{ textAlign: 'center' }}>
          <p style={{ color: 'var(--color-text-dim)' }}>Please select or create a group to view petitions.</p>
        </div>
      )}

      {activeGroupId && tab === 'trip_suggestion' && <TripSuggestionTab />}
      {activeGroupId && tab === 'add_member' && <AddMemberTab />}
      {activeGroupId && tab === 'money_back' && <MoneyBackTab />}
      {activeGroupId && tab === 'group_proposals' && <GroupProposalsTab />}
    </div>
  )
}

function TripSuggestionTab() {
  const { currentUser, activeGroupId } = useAuth()
  const petitions = useLiveQuery(
    () => (activeGroupId ? listTripSuggestions(activeGroupId) : Promise.resolve([])),
    [activeGroupId],
  )
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [titleError, setTitleError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  async function handleCreate() {
    if (!title.trim()) {
      setTitleError('Give the trip idea a title.')
      return
    }
    if (!currentUser || !activeGroupId) return
    setTitleError(undefined)
    setSaving(true)
    try {
      await runAction(
        () =>
          createTripSuggestion({
            group_id: activeGroupId,
            title: title.trim(),
            description: description.trim() || undefined,
            raised_by: currentUser.id,
          }),
        { errorMessage: "Couldn't post that trip idea. Try again." },
      )
    } catch {
      return
    } finally {
      setSaving(false)
    }
    setTitle('')
    setDescription('')
    setShowForm(false)
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <PixelButton small onClick={() => setShowForm((v) => !v)}>
          {showForm ? 'Cancel' : '+ Suggest a Trip'}
        </PixelButton>
      </div>

      {showForm && (
        <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
          <label style={labelStyle}>Trip idea</label>
          <PixelTextField value={title} onChange={setTitle} placeholder="e.g. Skardu this summer?" maxLength={60} />
          <FieldError message={titleError} />
          <label style={labelStyle}>Details (optional)</label>
          <PixelTextField value={description} onChange={setDescription} placeholder="Any details worth adding" maxLength={140} />
          <PixelButton block onClick={handleCreate} disabled={saving}>
            {saving ? 'Posting...' : 'Post It'}
          </PixelButton>
        </div>
      )}

      {(petitions ?? []).length === 0 && !showForm && (
        <p style={{ color: 'var(--color-text-dim)' }}>No trip ideas floated yet.</p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {(petitions ?? []).map((p) => (
          <Link key={p.id} to={`/petitions/trip-suggestions/${p.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="pixel-panel">
              <h2 style={{ marginBottom: 4 }}>{p.title}</h2>
              {p.description && <p style={{ margin: 0, color: 'var(--color-text-dim)', fontSize: 16 }}>{p.description}</p>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}

function GroupProposalsTab() {
  const { activeGroupId } = useAuth()
  const petitions = useLiveQuery(
    () => (activeGroupId ? listPetitionsForGroup(activeGroupId) : Promise.resolve([])),
    [activeGroupId],
  ) ?? []

  const groupPetitions = petitions.filter((p) => p.type === 'member_add' || p.type === 'governance_change')

  return (
    <div>
      {groupPetitions.length === 0 && (
        <p style={{ color: 'var(--color-text-dim)' }}>No group voting proposals yet.</p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {groupPetitions.map((p) => {
          const path = p.type === 'member_add' ? `member-add/${p.id}` : `governance-change/${p.id}`
          return (
            <Link key={p.id} to={`/petitions/${path}`} style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="pixel-panel">
                <h2 style={{ marginBottom: 4 }}>{p.title}</h2>
                <p style={{ margin: '0 0 6px', color: 'var(--color-text-dim)', fontSize: 14 }}>
                  Type: {p.type.replace('_', ' ').toUpperCase()}
                </p>
                <StatusBadge status={p.status} />
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

function AddMemberTab() {
  const { currentUser } = useAuth()
  const petitions = useLiveQuery(() => listAddMemberPetitions(), [])
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [nameError, setNameError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  async function handleCreate() {
    if (!name.trim()) {
      setNameError('Who are you nominating?')
      return
    }
    if (!currentUser) return
    setNameError(undefined)
    setSaving(true)
    try {
      await runAction(
        () => createAddMemberPetition({ raised_by: currentUser.id, nominee_name: name.trim(), nominee_contact: contact.trim() || undefined }),
        { errorMessage: "Couldn't post that nomination. Try again." },
      )
    } catch {
      return
    } finally {
      setSaving(false)
    }
    setName('')
    setContact('')
    setShowForm(false)
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <PixelButton small onClick={() => setShowForm((v) => !v)}>
          {showForm ? 'Cancel' : '+ Nominate'}
        </PixelButton>
      </div>

      {showForm && (
        <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
          <label style={labelStyle}>Nominee's name</label>
          <PixelTextField value={name} onChange={setName} placeholder="Full name" maxLength={40} />
          <FieldError message={nameError} />
          <label style={labelStyle}>Contact (for admin's reference)</label>
          <PixelTextField value={contact} onChange={setContact} placeholder="Phone / email (optional)" maxLength={60} />
          <PixelButton block onClick={handleCreate} disabled={saving}>
            {saving ? 'Posting...' : 'Post Nomination'}
          </PixelButton>
        </div>
      )}

      {(petitions ?? []).length === 0 && !showForm && (
        <p style={{ color: 'var(--color-text-dim)' }}>No nominations open.</p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {(petitions ?? []).map((p) => (
          <Link key={p.id} to={`/petitions/add-member/${p.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="pixel-panel">
              <h2 style={{ marginBottom: 4 }}>{p.title}</h2>
              <StatusBadge status={p.status} />
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}

function MoneyBackTab() {
  const { currentUser } = useAuth()
  const members = useLiveQuery(() => db.profiles.where('status').equals('active').toArray(), []) ?? []
  const [entries, setEntries] = useState<Awaited<ReturnType<typeof listMoneyBackPetitionsForUser>>>([])
  const tick = useLiveQuery(() => db.money_back_petitions.toArray(), [])

  const [showForm, setShowForm] = useState(false)
  const [amount, setAmount] = useState('')
  const [debtorId, setDebtorId] = useState('')
  const [visibility, setVisibility] = useState<'private' | 'witnessed'>('private')
  const [witnessMode, setWitnessMode] = useState<'open' | 'named'>('open')
  const [witnessId, setWitnessId] = useState('')
  const [formError, setFormError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    runAction(() => sweepMoneyBackDeadlines(), { errorMessage: "Couldn't check for expired claims." }).catch(() => {})
    runAction(() => sweepClanVoteDeadlines(), { errorMessage: "Couldn't check escalation deadlines." }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!currentUser) return
    listMoneyBackPetitionsForUser(currentUser.id)
      .then(setEntries)
      .catch((err) => console.error('Failed to load money-back petitions:', err))
  }, [currentUser, tick])

  async function handleCreate() {
    const amt = Number(amount)
    if (!debtorId) {
      setFormError('Pick who owes you.')
      return
    }
    if (!amount.trim() || Number.isNaN(amt) || amt <= 0) {
      setFormError('Enter an amount greater than 0.')
      return
    }
    if (visibility === 'witnessed' && witnessMode === 'named' && !witnessId) {
      setFormError('Pick a specific witness, or switch to "leave it open".')
      return
    }
    if (!currentUser) return
    setFormError(undefined)
    setSaving(true)
    try {
      await runAction(
        () =>
          createMoneyBackPetition({
            raised_by: currentUser.id,
            debtor_id: debtorId,
            amount: amt,
            visibility,
            witness_id: visibility === 'witnessed' && witnessMode === 'named' ? witnessId || undefined : undefined,
          }),
        { errorMessage: "Couldn't file that claim. Try again." },
      )
    } catch {
      return
    } finally {
      setSaving(false)
    }
    setAmount('')
    setDebtorId('')
    setVisibility('private')
    setWitnessMode('open')
    setWitnessId('')
    setShowForm(false)
  }

  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Unknown member'
  const debtorOptions = members.filter((m) => m.id !== currentUser?.id)

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <PixelButton small onClick={() => setShowForm((v) => !v)}>
          {showForm ? 'Cancel' : '+ File Claim'}
        </PixelButton>
      </div>

      {showForm && (
        <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
          <label style={labelStyle}>Who owes you?</label>
          <select value={debtorId} onChange={(e) => setDebtorId(e.target.value)} style={inputStyle}>
            <option value="">Choose...</option>
            {debtorOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </select>

          <label style={labelStyle}>Amount</label>
          <PixelNumberField value={amount} onChange={setAmount} placeholder="0.00" />

          <label style={labelStyle}>Visibility</label>
          <select value={visibility} onChange={(e) => setVisibility(e.target.value as 'private' | 'witnessed')} style={inputStyle}>
            <option value="private">Private — just the two of us</option>
            <option value="witnessed">Witnessed — visible to others</option>
          </select>

          {visibility === 'witnessed' && (
            <>
              <label style={labelStyle}>Witness</label>
              <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                <PixelButton
                  small
                  variant={witnessMode === 'open' ? 'teal' : 'ghost'}
                  onClick={() => {
                    setWitnessMode('open')
                    setWitnessId('')
                  }}
                >
                  Leave Open
                </PixelButton>
                <PixelButton small variant={witnessMode === 'named' ? 'teal' : 'ghost'} onClick={() => setWitnessMode('named')}>
                  Name Someone
                </PixelButton>
              </div>
              {witnessMode === 'open' ? (
                <p style={{ fontSize: 14, color: 'var(--color-text-dim)', marginTop: -4 }}>
                  Anyone in the clan can opt in to witness this claim.
                </p>
              ) : (
                <select value={witnessId} onChange={(e) => setWitnessId(e.target.value)} style={inputStyle}>
                  <option value="">Choose a witness...</option>
                  {members
                    .filter((m) => m.id !== currentUser?.id && m.id !== debtorId)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.display_name}
                      </option>
                    ))}
                </select>
              )}
            </>
          )}

          <FieldError message={formError} />
          <PixelButton block onClick={handleCreate} disabled={saving}>
            {saving ? 'Filing...' : 'File Claim'}
          </PixelButton>
          <p style={{ fontSize: 13, color: 'var(--color-text-dim)', marginTop: 8 }}>
            They'll have 24 hours to accept or reject with a reason.
          </p>
        </div>
      )}

      {entries.length === 0 && !showForm && <p style={{ color: 'var(--color-text-dim)' }}>No money-back claims yet.</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {entries.map(({ petition, details }) => (
          <Link key={petition.id} to={`/petitions/money-back/${petition.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="pixel-panel">
              <h2 style={{ marginBottom: 4 }}>
                {nameOf(details.creditor_id)} ← {nameOf(details.debtor_id)}
              </h2>
              <p style={{ margin: 0, fontSize: 20 }}>{details.amount.toFixed(2)}</p>
              <StatusBadge status={details.resolution_status} />
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const color =
    status === 'accepted' || status === 'auto_accepted' || status === 'resolved_favor_poster'
      ? 'var(--color-green)'
      : status === 'rejected' || status === 'resolved_favor_debtor'
        ? 'var(--color-red)'
        : status === 'needs_admin_review'
          ? 'var(--color-yellow)'
          : 'var(--color-teal)'
  return (
    <span style={{ fontFamily: 'var(--font-pixel)', fontSize: 8, color, textTransform: 'uppercase' }}>
      {status.replace(/_/g, ' ')}
    </span>
  )
}
