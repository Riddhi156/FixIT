import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import {
  Sparkles,
  Wrench,
  Activity,
  Plus,
  Building,
  ChevronRight,
  CheckCircle,
  AlertTriangle,
  Calendar,
  Clock,
  ArrowRight
} from 'lucide-react'
import SidebarLayout from '@/components/common/SidebarLayout'
import { useAuthStore } from '@/store/authStore'
import { useTranslation } from 'react-i18next'
import { API_BASE } from '@/lib/api'

interface BookingItem {
  id: number
  category: string
  issue: string
  status: string
  scheduled_time: string
  payment_amount: number
}

export default function Dashboard() {
  const { t } = useTranslation()
  const { user } = useAuthStore()
  const [bookings, setBookings] = useState<BookingItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    axios.get(`${API_BASE}/api/bookings`)
      .then(res => setBookings(res.data))
      .catch(err => console.error("Failed fetching bookings:", err))
      .finally(() => setLoading(false))
  }, [])

  const activeBookings = bookings.filter(b => b.status !== 'completed' && b.status !== 'cancelled')

  return (
    <SidebarLayout>
      <div className="flex flex-col gap-10 max-w-6xl mx-auto">
        
        {/* Page Header */}
        <div className="text-center py-6 border-b border-border/40 max-w-xl mx-auto flex flex-col gap-2">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">Client Portal</span>
          <h1 className="font-luxury text-3xl font-black text-foreground">{t('dashboard.metrics', 'YOUR DASHBOARD')}</h1>
          <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
            Welcome back, {user.displayName}. Your properties are running smoothly.
          </p>
        </div>

        {/* Hero CTA Strip — a deliberately fixed ink panel, independent of light/dark mode */}
        <div className="flex flex-col md:flex-row justify-between items-center gap-6 bg-[#1c1626] text-[#f8f4ec] p-8">
          <div>
            <span className="text-[9px] font-bold tracking-[0.3em] uppercase text-[#f8f4ec]/60">Quick Action</span>
            <h2 className="font-luxury text-xl font-black tracking-wider mt-1">DIAGNOSE AN ISSUE</h2>
            <p className="text-[10px] text-[#f8f4ec]/70 font-semibold mt-1">Upload a photo and let AI identify defects instantly.</p>
          </div>
          <Link
            to="/client/diagnose"
            className="border border-accent hover:bg-accent hover:text-[#1c1626] text-[#f8f4ec] font-bold text-[10px] tracking-[0.2em] uppercase py-3.5 px-8 rounded-none transition shrink-0 flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" /> Launch Scanner
          </Link>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

          {/* Health Score */}
          <div className="bg-card border border-border/60 p-6 rounded-none flex flex-col gap-4 items-center text-center">
            <h3 className="font-luxury text-[11px] font-black tracking-widest w-full text-left border-b border-border/40 pb-3">Home Health Index</h3>
            <div className="relative w-28 h-28 flex items-center justify-center my-4">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                <path className="text-muted" strokeWidth="3" stroke="currentColor" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                <path className="text-foreground" strokeDasharray="94, 100" strokeWidth="3" strokeLinecap="round" stroke="currentColor" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="text-2xl font-serif font-black">94</span>
                <span className="text-[8px] uppercase font-bold tracking-wider text-muted-foreground">Safety Index</span>
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground font-semibold">Based on appliance ages, warranty statuses, and pending repairs.</p>
          </div>

          {/* Active Checklist */}
          <div className="bg-card border border-border/60 p-6 rounded-none flex flex-col gap-4">
            <h3 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">Active Alerts</h3>
            <div className="flex flex-col gap-3 flex-1">
              <div className="flex items-center gap-3 p-3 bg-muted border border-border/60">
                <CheckCircle className="w-4 h-4 text-green-600 shrink-0" />
                <div className="text-xs">
                  <p className="font-bold">Water Leak Monitor</p>
                  <p className="text-muted-foreground text-[10px]">Active · Online</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 bg-muted border border-border/60">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <div className="text-xs">
                  <p className="font-bold">AC Filter Change</p>
                  <p className="text-muted-foreground text-[10px]">Due in 5 days</p>
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming Services */}
          <div className="bg-card border border-border/60 p-6 rounded-none flex flex-col gap-4">
            <h3 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">{t('dashboard.pending_tasks', 'Upcoming Services')}</h3>
            {loading ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="w-5 h-5 border-2 border-muted border-t-foreground rounded-full animate-spin"></div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col gap-3">
                {(activeBookings.length > 0 ? activeBookings : [
                  { id: 999, category: 'Plumbing', issue: 'Leaking Pipe', status: 'dispatching', scheduled_time: 'Tomorrow, 10:00 AM' }
                ]).map((b: any) => (
                  <div key={b.id} className="p-3 bg-muted border border-border/60 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold capitalize">{b.category} Repair</p>
                      <p className="text-[10px] text-muted-foreground flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3" /> {b.scheduled_time}
                      </p>
                    </div>
                    <span className="text-[8px] bg-foreground text-background font-bold px-2 py-0.5 uppercase tracking-wider">
                      {b.status}
                    </span>
                  </div>
                ))}
                <Link to="/client/booking" className="text-foreground text-[10px] font-bold uppercase tracking-wider hover:underline mt-1 self-start flex items-center gap-0.5">
                  View Dispatches <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            )}
          </div>

        </div>

        {/* Properties List */}
        <div className="flex flex-col gap-4 border-t border-border/40 pt-8">
          <div className="flex justify-between items-center">
            <h3 className="font-luxury text-sm font-black tracking-widest">{t('profile.properties', 'REGISTERED PROPERTIES')}</h3>
            <Link to="/client/profile" className="text-foreground text-[10px] font-bold uppercase tracking-wider hover:underline flex items-center gap-1">
              Add Property <Plus className="w-3 h-3" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {user.properties.map((prop) => (
              <div key={prop.id} className="bg-card border border-border/60 p-5 rounded-none flex items-center gap-4 hover:border-foreground/30 transition">
                <div className="w-10 h-10 bg-muted/60 text-foreground rounded-none flex items-center justify-center">
                  <Building className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-xs uppercase tracking-wider">{prop.name}</p>
                  <p className="text-[10px] text-muted-foreground truncate mt-0.5">{prop.address}</p>
                  <span className="inline-block mt-2 text-[8px] font-bold px-2 py-0.5 bg-muted text-muted-foreground uppercase tracking-wider">
                    {prop.type}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
              </div>
            ))}
          </div>
        </div>

      </div>
    </SidebarLayout>
  )
}
