import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { createListBranch, getListCategory, listBranchesForCategory, listItemsForBranch } from '../services/lists'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import { FieldError } from '../components/FieldError'
import { inputStyle, labelStyle } from '../styles/formStyles'
import type { ListBranchMode } from '../types/db'

export function ListCategoryScreen() {
  const { categoryId } = useParams<{ categoryId: string }>()
  const { currentUser } = useAuth()
  const category = useLiveQuery(() => (categoryId ? getListCategory(categoryId) : undefined), [categoryId])
  const branches = useLiveQuery(() => (categoryId ? listBranchesForCategory(categoryId) : []), [categoryId]) ?? []

  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [mode, setMode] = useState<ListBranchMode>('archive')
  const [nameError, setNameError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  async function handleCreate() {
    if (!name.trim()) {
      setNameError('Give the branch a name.')
      return
    }
    if (!categoryId || !currentUser) return
    setNameError(undefined)
    setSaving(true)
    try {
      await runAction(
        () => createListBranch({ category_id: categoryId, name: name.trim(), mode, created_by: currentUser.id }),
        { errorMessage: "Couldn't create that branch. Try again." },
      )
    } catch {
      return
    } finally {
      setSaving(false)
    }
    setName('')
    setMode('archive')
    setShowForm(false)
  }

  if (category === undefined) return null
  if (category === null) return <div className="app-content">Category not found.</div>

  return (
    <div className="app-content">
      <ScreenHeader
        title={category.name}
        back
        action={
          <PixelButton small onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Cancel' : '+ Branch'}
          </PixelButton>
        }
      />

      {showForm && (
        <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
          <h3>New Branch</h3>
          <label style={labelStyle}>Name</label>
          <PixelTextField value={name} onChange={setName} placeholder="e.g. Karachi, 90s Bollywood..." maxLength={40} />
          <FieldError message={nameError} />

          <label style={labelStyle}>Mode</label>
          <select value={mode} onChange={(e) => setMode(e.target.value as ListBranchMode)} style={inputStyle}>
            <option value="archive">Archive — rated 1-8 with reviews</option>
            <option value="wishlist">Wishlist — just notes, no rating</option>
          </select>

          <PixelButton block onClick={handleCreate} disabled={saving}>
            {saving ? 'Saving...' : 'Create Branch'}
          </PixelButton>
        </div>
      )}

      {branches.length === 0 && !showForm && <p style={{ color: 'var(--color-text-dim)' }}>No branches yet.</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {branches.map((b) => (
          <Link key={b.id} to={`/lists/${categoryId}/${b.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <BranchCard branchId={b.id} name={b.name} mode={b.mode} />
          </Link>
        ))}
      </div>
    </div>
  )
}

function BranchCard({ branchId, name, mode }: { branchId: string; name: string; mode: ListBranchMode }) {
  const items = useLiveQuery(() => listItemsForBranch(branchId), [branchId]) ?? []
  return (
    <div className="pixel-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2 style={{ marginBottom: 4 }}>{name}</h2>
        <span style={{ fontFamily: 'var(--font-pixel)', fontSize: 8, color: mode === 'archive' ? 'var(--color-teal)' : 'var(--color-yellow)' }}>
          {mode.toUpperCase()}
        </span>
      </div>
      <p style={{ margin: 0, fontSize: 15, color: 'var(--color-text-dim)' }}>{items.length} item{items.length === 1 ? '' : 's'}</p>
    </div>
  )
}
