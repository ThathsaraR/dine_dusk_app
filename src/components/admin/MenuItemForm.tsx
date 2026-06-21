'use client'
import { useState, useEffect } from 'react'
import Image from 'next/image'

type Category = { id: number; name: string }
type Portion  = { label: string; price: string }

export default function MenuItemForm() {
  const [categories, setCategories] = useState<Category[]>([])
  const [imageUrl,   setImageUrl]   = useState('')
  const [preview,    setPreview]    = useState('')
  const [uploading,  setUploading]  = useState(false)
  const [hasPortion, setHasPortion] = useState(false)
  const [portions,   setPortions]   = useState<Portion[]>([
    { label: '', price: '' },
    { label: '', price: '' },
  ])
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    fetch('/api/categories')
      .then(r => r.json())
      .then(setCategories)
  }, [])

  async function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setPreview(URL.createObjectURL(file))
    setUploading(true)

    const fd = new FormData()
    fd.append('image', file)

    const res  = await fetch('/api/upload', { method: 'POST', body: fd })
    const data = await res.json()

    if (data.url) setImageUrl(data.url)
    setUploading(false)
  }

  function updatePortion(index: number, field: keyof Portion, value: string) {
    setPortions(prev => prev.map((p, i) => i === index ? { ...p, [field]: value } : p))
  }

  function addPortion() {
    setPortions(prev => [...prev, { label: '', price: '' }])
  }

  function removePortion(index: number) {
    setPortions(prev => prev.filter((_, i) => i !== index))
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)

    const fd   = new FormData(e.currentTarget)
    const body = {
      name:        fd.get('name'),
      description: fd.get('description'),
      price:       parseFloat(fd.get('price') as string),
      categoryId:  parseInt(fd.get('categoryId') as string),
      image:       imageUrl,
      hasPortion,
      portions: hasPortion
        ? portions.map(p => ({ label: p.label, price: parseFloat(p.price) }))
        : [],
    }

    const res = await fetch('/api/menu-items', {
      method:  'POST',
      body:    JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    })

    if (res.ok) {
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
      // reset form
      setImageUrl(''); setPreview(''); setHasPortion(false)
      setPortions([{ label: '', price: '' }, { label: '', price: '' }])
      ;(e.target as HTMLFormElement).reset()
    }

    setSaving(false)
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

      <input name="name" placeholder="Item name" required />

      <textarea name="description" placeholder="Description (optional)" />

      <select name="categoryId" required>
        <option value="">Select category</option>
        {categories.map(c => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>

      {/* image upload */}
      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageChange} />
      {uploading && <p>Uploading image...</p>}
      {preview && (
        <Image src={preview} alt="Preview" width={160} height={110}
          style={{ objectFit: 'cover', borderRadius: 8 }} />
      )}

      {/* portion toggle */}
      <label>
        <input type="checkbox" checked={hasPortion}
          onChange={e => setHasPortion(e.target.checked)} />
        {' '}This item has size portions (e.g. Half / Full)
      </label>

      {hasPortion ? (
        <div>
          {portions.map((p, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
              <input placeholder="Label (e.g. Half)"
                value={p.label} onChange={e => updatePortion(i, 'label', e.target.value)} required />
              <input placeholder="Price" type="number" step="0.01"
                value={p.price} onChange={e => updatePortion(i, 'price', e.target.value)} required />
              {portions.length > 1 &&
                <button type="button" onClick={() => removePortion(i)}>✕</button>}
            </div>
          ))}
          <button type="button" onClick={addPortion}>+ Add portion</button>
        </div>
      ) : (
        <input name="price" type="number" step="0.01" placeholder="Price" required />
      )}

      <button type="submit" disabled={saving || uploading}>
        {saving ? 'Saving...' : 'Save menu item'}
      </button>

      {success && <p style={{ color: 'green' }}>✓ Menu item saved!</p>}
    </form>
  )
}