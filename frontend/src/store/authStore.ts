import { create } from 'zustand'
import axios from 'axios'
import { API_BASE } from '@/lib/api'

export interface UserProperty {
  id: string
  name: string
  address: string
  type: 'Apartment' | 'House' | 'Office'
}

export interface UserProfile {
  uid: string
  email: string
  displayName: string
  photoURL?: string
  role: 'user' | 'technician'
  phone?: string
  properties: UserProperty[]
}

interface AuthState {
  user: UserProfile | null
  loading: boolean
  error: string | null
  setUser: (user: UserProfile | null) => void
  loginMock: (role?: 'user' | 'technician') => Promise<void>
  logout: () => Promise<void>
  addProperty: (name: string, address: string, type: 'Apartment' | 'House' | 'Office') => Promise<void>
  deleteProperty: (propertyId: string) => Promise<void>
  syncProfile: () => Promise<void>
}

export const DEFAULT_USER: UserProfile = {
  uid: 'usr_live_9a82c1',
  email: 'tanmay@fixit.com',
  displayName: 'Tanmay Khosla',
  role: 'user',
  phone: '+91 98765 43210',
  properties: [
    { id: '1', name: 'Primary Residence', address: 'AeroCity Mohali Punjab', type: 'Apartment' }
  ]
}

// Retrieve cached session from localStorage if exists
const cachedUserStr = localStorage.getItem('fixit_user')
let initialUser: UserProfile = DEFAULT_USER
try {
  if (cachedUserStr) {
    initialUser = JSON.parse(cachedUserStr)
    
    // Ensure properties are reset if they were wiped by the technician mode
    if (!initialUser.properties || initialUser.properties.length === 0) {
      initialUser.properties = DEFAULT_USER.properties
    }
  }
} catch (e) {
  console.error("Failed to parse cached user:", e)
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: initialUser,
  loading: false,
  error: null,
  setUser: (user) => {
    if (user) {
      localStorage.setItem('fixit_user', JSON.stringify(user))
    } else {
      localStorage.removeItem('fixit_user')
    }
    set({ user })
  },
  
  loginMock: async (role = 'user') => {
    set({ loading: true, error: null })
    try {
      const authCredentials = {
        user: { email: 'tanmay@fixit.com', displayName: 'Tanmay Khosla', role: 'user' },
        technician: { email: 'technician@fixit.com', displayName: 'Ramesh Kumar', role: 'technician' }
      }
      
      const { email, displayName } = authCredentials[role]
      
      // Register or Login on backend engine
      const res = await axios.post(`${API_BASE}/api/auth/register-or-login`, {
        email,
        display_name: displayName,
        role: role
      })
      
      const dbUser = res.data
      
      const mappedUser: UserProfile = {
        uid: dbUser.uid || `usr_live_${dbUser.id}`,
        email: dbUser.email,
        displayName: dbUser.display_name,
        photoURL: dbUser.photo_url,
        role: dbUser.role as 'user' | 'technician',
        phone: dbUser.phone || '',
        properties: (dbUser.properties || []).map((p: any) => ({
          id: String(p.id),
          name: p.name,
          address: p.address,
          type: p.property_type
        }))
      }
      
      localStorage.setItem('fixit_user', JSON.stringify(mappedUser))
      set({ user: mappedUser, loading: false })
    } catch (e: any) {
      console.warn('Backend API unreachable or hosting in static demo mode (Netlify). Switching to local demo profile:', e.message);
      const demoProfiles: Record<'user' | 'technician', UserProfile> = {
        user: {
          uid: 'usr_demo_client_101',
          email: 'tanmay@fixit.com',
          displayName: 'Tanmay Khosla',
          role: 'user',
          phone: '+91 98765 43210',
          properties: [
            { id: '1', name: 'Home Residence', address: 'Bandra West, Mumbai', type: 'Residential' },
            { id: '2', name: 'Downtown Studio', address: 'Lower Parel, Mumbai', type: 'Commercial' }
          ]
        },
        technician: {
          uid: 'usr_demo_tech_202',
          email: 'technician@fixit.com',
          displayName: 'Ramesh Kumar',
          role: 'technician',
          phone: '+91 98111 22233',
          properties: []
        }
      };
      const fallbackUser = demoProfiles[role];
      localStorage.setItem('fixit_user', JSON.stringify(fallbackUser));
      set({ user: fallbackUser, loading: false, error: null });
    }
  },
  
  logout: async () => {
    set({ loading: true })
    await new Promise((resolve) => setTimeout(resolve, 300))
    localStorage.removeItem('fixit_user')
    set({ user: DEFAULT_USER, loading: false })
  },

  addProperty: async (name, address, type) => {
    const { user } = get()
    if (!user) return
    set({ loading: true, error: null })
    try {
      const res = await axios.post(`${API_BASE}/api/auth/properties`, {
        name,
        address,
        property_type: type
      }, {
        params: { email: user.email }
      })
      
      const newProp = res.data
      const updatedProperties = [
        ...user.properties,
        {
          id: String(newProp.id),
          name: newProp.name,
          address: newProp.address,
          type: newProp.property_type as 'Apartment' | 'House' | 'Office'
        }
      ]
      
      const updatedUser = { ...user, properties: updatedProperties }
      localStorage.setItem('fixit_user', JSON.stringify(updatedUser))
      set({
        user: updatedUser,
        loading: false
      })
    } catch (e: any) {
      set({ error: e.response?.data?.detail || e.message || 'Failed to add property', loading: false })
    }
  },

  deleteProperty: async (propertyId) => {
    const { user } = get()
    if (!user) return
    set({ loading: true, error: null })
    try {
      await axios.delete(`${API_BASE}/api/auth/properties/${propertyId}`, {
        params: { email: user.email }
      })
      
      const updatedProperties = user.properties.filter(p => p.id !== propertyId)
      const updatedUser = { ...user, properties: updatedProperties }
      localStorage.setItem('fixit_user', JSON.stringify(updatedUser))
      
      set({
        user: updatedUser,
        loading: false
      })
    } catch (e: any) {
      set({ error: e.response?.data?.detail || e.message || 'Failed to delete property', loading: false })
    }
  },

  syncProfile: async () => {
    const { user } = get()
    if (!user) return
    try {
      const res = await axios.get(`${API_BASE}/api/auth/profile`, {
        params: { email: user.email }
      })
      const dbUser = res.data
      const mappedUser: UserProfile = {
        uid: dbUser.uid || `usr_live_${dbUser.id}`,
        email: dbUser.email,
        displayName: dbUser.display_name,
        photoURL: dbUser.photo_url,
        role: dbUser.role as 'user' | 'technician',
        phone: dbUser.phone || '',
        properties: (dbUser.properties || []).map((p: any) => ({
          id: String(p.id),
          name: p.name,
          address: p.address,
          type: p.property_type
        }))
      }
      localStorage.setItem('fixit_user', JSON.stringify(mappedUser))
      set({ user: mappedUser })
    } catch (e) {
      console.error("Failed to sync profile:", e)
    }
  }
}))
