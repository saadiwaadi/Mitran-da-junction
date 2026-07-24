import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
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
  const { currentUser } = useAuth()
  const categories = useLiveQuery(() => listCategories(), [])
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  async function handleCreate() {
    if (!name.trim()) {
      setNameError('Give the category a name.')
      return
    }
    if (!currentUser) return
    setNameError(undefined)
    setSaving(true)
    try {
      await runAction(() => createListCategory(name.trim(), currentUser.id), {
        errorMessage: "Couldn't create that category. Try again.",
      })
    } catch {
      return
    } finally {
      setSaving(false)
    }
    setName('')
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
