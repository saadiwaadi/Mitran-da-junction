import { useState, useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { createListCategory, listBranchesForCategory, listCategories } from '../services/lists'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import { FieldError } from '../components/FieldError'

// Fully dynamic — nothing here assumes "Places" or "Movies" exist. A
// category is just a name a member typed in; Archive/Wishlist mode lives
// on the Branch, one layer down.
export function ListsHomeScreen() {
  const { currentUser, activeGroupId } = useAuth()
  const categories = useLiveQuery(
    () => (activeGroupId ? listCategories(activeGroupId) : Promise.resolve([])),
    [activeGroupId],
  )
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  // Participant checklist state
  const [selectedMembers, setSelectedMembers] = useState<string[]>([])

  const groupMembers = useLiveQuery(async () => {
    if (!activeGroupId) return []
    const relations = await db.group_members.where('group_id').equals(activeGroupId).toArray()
    const userIds = relations.map((r: any) => r.user_id)
    if (userIds.length === 0) return []
    return db.profiles.where('id').anyOf(userIds).toArray()
  }, [activeGroupId]) ?? []

  useEffect(() => {
    if (currentUser && showForm) {
      setSelectedMembers([currentUser.id])
    }
  }, [showForm, currentUser])

  if (!activeGroupId) {
    return (
      <div className="app-content">
        <ScreenHeader title="Lists" />
        <div className="pixel-panel" style={{ textAlign: 'center' }}>
          <p style={{ color: 'var(--color-text-dim)' }}>Please select or create a group to view and create list categories.</p>
        </div>
      </div>
    )
  }

  async function handleCreate() {
    if (!name.trim()) {
      setNameError('Give the category a name.')
      return
    }
    if (!currentUser) return
    if (selectedMembers.length === 0) {
      setNameError('Select at least one participant.')
      return
    }
    setNameError(undefined)
    setSaving(true)
    try {
      await runAction(
        () =>
          createListCategory({
            group_id: activeGroupId!,
            name: name.trim(),
            created_by: currentUser.id,
            member_ids: selectedMembers,
          }),
        {
          errorMessage: "Couldn't create that category. Try again.",
        },
      )
    } catch {
      return
    } finally {
      setSaving(false)
    }
    setName('')
    setSelectedMembers([currentUser.id])
    setShowForm(false)
  }

  return (
    <div className="app-content">
      <ScreenHeader
        title="Lists"
        action={
          <PixelButton small onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Cancel' : '+ Category'}
          </PixelButton>
        }
      />

      {showForm && (
        <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
          <h3>New Category</h3>
          <PixelTextField value={name} onChange={setName} placeholder="e.g. Places, Movies, Snacks..." maxLength={40} />
          <FieldError message={nameError} />

          <label style={{ display: 'block', margin: '12px 0 6px', fontSize: 14 }}>Involved Members</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
            {groupMembers.map((m: any) => (
              <label key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16 }}>
                <input
                  type="checkbox"
                  checked={selectedMembers.includes(m.id)}
                  disabled={m.id === currentUser?.id}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedMembers([...selectedMembers, m.id])
                    } else {
                      setSelectedMembers(selectedMembers.filter((id) => id !== m.id))
                    }
                  }}
                />
                {m.display_name} {m.id === currentUser?.id ? '(Creator)' : ''}
              </label>
            ))}
          </div>

          <PixelButton block onClick={handleCreate} disabled={saving}>
            {saving ? 'Saving...' : 'Create Category'}
          </PixelButton>
        </div>
      )}

      {(categories ?? []).length === 0 && !showForm && (
        <p style={{ color: 'var(--color-text-dim)' }}>No categories yet — the clan hasn't started a list.</p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {(categories ?? []).map((c) => (
          <Link key={c.id} to={`/lists/${c.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <CategoryCard categoryId={c.id} name={c.name} />
          </Link>
        ))}
      </div>
    </div>
  )
}

function CategoryCard({ categoryId, name }: { categoryId: string; name: string }) {
  const branches = useLiveQuery(() => listBranchesForCategory(categoryId), [categoryId]) ?? []
  return (
    <div className="pixel-panel">
      <h2 style={{ marginBottom: 4 }}>{name}</h2>
      <p style={{ margin: 0, fontSize: 15, color: 'var(--color-text-dim)' }}>
        {branches.length === 0 ? 'No branches yet' : branches.map((b) => b.name).join(', ')}
      </p>
    </div>
  )
}
