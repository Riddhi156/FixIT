import React, { useState } from 'react'
import SidebarLayout from '@/components/common/SidebarLayout'
import { User, Building, MapPin, Plus, Trash2, Home, Briefcase, Landmark, X } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useTranslation } from 'react-i18next'

export default function Profile() {
  const { t } = useTranslation()
  const { user, addProperty, deleteProperty, loading, error } = useAuthStore()
  const [showAddForm, setShowAddForm] = useState(false)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [type, setType] = useState<'Apartment' | 'House' | 'Office'>('Apartment')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name || !address) return
    await addProperty(name, address, type)
    if (!error) {
      setName('')
      setAddress('')
      setType('Apartment')
      setShowAddForm(false)
    }
  }

  const getPropertyIcon = (propType: string) => {
    if (propType === 'House') return <Home className="w-4 h-4" />
    if (propType === 'Office') return <Briefcase className="w-4 h-4" />
    return <Landmark className="w-4 h-4" />
  }

  return (
    <SidebarLayout>
      <div className="flex flex-col gap-8 max-w-4xl mx-auto">
        
        {/* Page Header */}
        <div className="text-center py-6 border-b border-border/40 max-w-xl mx-auto flex flex-col gap-2">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">{t('profile.my_account')}</span>
          <h1 className="font-luxury text-3xl font-black text-foreground">{t('profile.title')}</h1>
          <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
            {t('profile.subtitle')}
          </p>
        </div>

        {/* User Card */}
        <div className="bg-card border border-border/60 p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-4">
            <img 
              src={user?.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?q=80&w=150'} 
              alt={user?.displayName || 'User'} 
              className="w-14 h-14 object-cover border border-border/60" 
            />
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider">{user?.displayName || 'Guest User'}</h2>
              <p className="text-[10px] text-muted-foreground mt-0.5">{user?.email || 'user@fixit.com'}</p>
              <p className="text-[10px] text-muted-foreground">{user?.phone || 'No phone number provided'}</p>
            </div>
          </div>
          <span className="text-[8px] uppercase font-bold tracking-[0.2em] bg-foreground text-background px-3 py-1.5 capitalize">
            {user?.role || 'user'} {t('profile.user_role')}
          </span>
        </div>

        {/* Properties Section */}
        <div className="flex flex-col gap-4 border-t border-border/40 pt-8">
          <div className="flex justify-between items-center">
            <h3 className="font-luxury text-sm font-black tracking-widest flex items-center gap-2">
              <Building className="w-4 h-4" /> {t('profile.properties')}
            </h3>
            {!showAddForm && (
              <button 
                onClick={() => setShowAddForm(true)}
                className="bg-foreground text-background hover:bg-foreground/90 font-bold text-[10px] uppercase tracking-wider px-5 py-2.5 transition flex items-center gap-1"
              >
                {t('profile.add_property')} <Plus className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Inline Add Form */}
          {showAddForm && (
            <form onSubmit={handleSubmit} className="bg-muted border border-border/60 p-6 flex flex-col gap-4">
              <div className="flex justify-between items-center border-b border-border/40 pb-3">
                <h4 className="font-bold text-[10px] uppercase tracking-[0.2em]">New Property Details</h4>
                <button 
                  type="button" 
                  onClick={() => setShowAddForm(false)}
                  className="p-1 hover:bg-muted text-muted-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Property Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Indiranagar Flat, Parents' House"
                    className="border border-border/60 bg-card p-3 text-xs focus:outline-none focus:border-foreground"
                  />
                </div>
                
                <div className="flex flex-col gap-1">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Property Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as any)}
                    className="border border-border/60 bg-card p-3 text-xs focus:outline-none focus:border-foreground"
                  >
                    <option value="Apartment">Apartment</option>
                    <option value="House">House</option>
                    <option value="Office">Office</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Complete Address</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, locality, landmarks, city, state, pincode"
                  className="border border-border/60 bg-card p-3 text-xs focus:outline-none focus:border-foreground"
                />
              </div>

              {error && <p className="text-red-600 text-xs font-semibold">{error}</p>}

              <div className="flex justify-end gap-3 mt-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="border border-border/60 hover:bg-muted font-bold text-[10px] uppercase tracking-wider px-5 py-2.5 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-foreground text-background font-bold text-[10px] uppercase tracking-wider px-6 py-2.5 hover:bg-foreground/90 transition disabled:opacity-40"
                >
                  {loading ? 'Adding...' : 'Add Property'}
                </button>
              </div>
            </form>
          )}

          {/* Properties Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {user.properties.length === 0 ? (
              <div className="sm:col-span-2 bg-muted border border-border/60 p-8 text-center text-muted-foreground text-xs">
                No properties registered yet. Click "Add Property" to get started.
              </div>
            ) : (
              user.properties.map((prop) => (
                <div key={prop.id} className="bg-card border border-border/60 p-5 flex items-start gap-4 hover:border-foreground/30 transition group relative">
                  <div className="w-9 h-9 bg-muted/60 text-foreground flex items-center justify-center shrink-0">
                    {getPropertyIcon(prop.type)}
                  </div>
                  
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-xs uppercase tracking-wider">{prop.name}</p>
                    <p className="text-[10px] text-muted-foreground leading-normal mt-1 flex items-start gap-1">
                      <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-muted-foreground/60" />
                      <span className="truncate">{prop.address}</span>
                    </p>
                    <div className="mt-2.5">
                      <span className="text-[8px] font-bold uppercase tracking-wider bg-muted border border-border/60 px-2 py-0.5 text-muted-foreground">
                        {prop.type}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => deleteProperty(prop.id)}
                    className="p-1.5 hover:bg-red-50 hover:text-red-600 text-muted-foreground transition self-start"
                    title="Delete property"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </SidebarLayout>
  )
}
