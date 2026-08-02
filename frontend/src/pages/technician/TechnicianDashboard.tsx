import React, { useState, useEffect } from 'react'
import axios from 'axios'
import { Link, useNavigate } from 'react-router-dom'
import {
  Clock,
  TrendingUp,
  Wrench,
  ArrowRight
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import SidebarLayout from '@/components/common/SidebarLayout'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer } from 'recharts'
import { API_BASE } from '@/lib/api'

interface BookingItem {
  id: number
  category: string
  issue: string
  status: string
  scheduled_time: string
  payment_amount: number
}

export default function TechnicianDashboard() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [bookings, setBookings] = useState<BookingItem[]>([])
  const [loading, setLoading] = useState(true)
  const [showChart, setShowChart] = useState(false)

  const monthlyEarnings = [
    { month: 'Jan', income: 45000 },
    { month: 'Feb', income: 52000 },
    { month: 'Mar', income: 48000 },
    { month: 'Apr', income: 61000 },
    { month: 'May', income: 58000 },
    { month: 'Jun', income: 64000 },
    { month: 'Jul', income: 68900 }
  ]

  const fetchBookings = () => {
    axios.get(`${API_BASE}/api/bookings`)
      .then(res => setBookings(res.data))
      .catch(err => console.error("Error fetching pro bookings:", err))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchBookings()
  }, [])

  const handleUpdateStatus = (id: number, nextStatus: string) => {
    axios.post(`${API_BASE}/api/bookings/${id}/review`, {
      rating: 5.0,
      comment: "Marked complete by pro dashboard trigger."
    })
      .then(() => fetchBookings())
      .catch(err => console.error(err))
  }

  const activeJobs = bookings.filter(b => b.status !== 'completed' && b.status !== 'cancelled')

  return (
    <SidebarLayout>
      <div className="flex flex-col gap-8 max-w-6xl mx-auto">

        {/* Page Header */}
        <div className="text-center py-6 border-b border-border/40 max-w-xl mx-auto flex flex-col gap-2">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">{t('tech.profile.portal_title')}</span>
          <h1 className="font-luxury text-3xl font-black text-foreground">{t('tech.dashboard.title')}</h1>
          <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
            {t('tech.dashboard.subtitle')}
          </p>
        </div>

        <div className="flex flex-col gap-6">

          {/* Earnings Cards */}
          <div className="bg-card border border-border/60 p-6 flex flex-col gap-6">
            <div className="flex justify-between items-center border-b border-border/40 pb-3">
              <p className="text-[9px] uppercase font-bold text-muted-foreground tracking-[0.2em]">{t('tech.dashboard.weekly_earnings')}</p>
              <span className="text-[9px] bg-foreground text-background px-3 py-1.5 font-bold flex items-center gap-1 uppercase tracking-wider">
                <TrendingUp className="w-3 h-3" /> {t('tech.dashboard.vs_last_week')}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="flex flex-col gap-2 border border-border/60 bg-muted/30 p-6 items-center justify-center text-center">
                <span className="text-[32px] font-black font-serif text-foreground leading-none">₹2,450</span>
                <span className="text-xs text-muted-foreground font-semibold">{t('tech.dashboard.todays_earnings')}</span>
              </div>
              <div className="flex flex-col gap-2 border border-border/60 bg-muted/30 p-6 items-center justify-center text-center">
                <span className="text-[32px] font-black font-serif text-foreground leading-none">₹16,450</span>
                <span className="text-xs text-muted-foreground font-semibold">{t('tech.dashboard.this_weeks_earnings')}</span>
              </div>
              <div className="flex flex-col gap-2 border border-border/60 bg-muted/30 p-6 items-center justify-center text-center">
                <span className="text-[32px] font-black font-serif text-foreground leading-none">₹68,900</span>
                <span className="text-xs text-muted-foreground font-semibold">{t('tech.dashboard.this_months_earnings')}</span>
              </div>
            </div>

            {/* Toggle Button */}
            <div className="flex justify-center mt-2">
              <button
                onClick={() => setShowChart(!showChart)}
                className="px-6 py-2 text-[10px] font-bold uppercase tracking-widest border border-border/60 text-muted-foreground hover:bg-foreground hover:text-background transition-colors"
              >
                {showChart ? t('tech.dashboard.hide_chart', 'Hide Chart') : t('tech.dashboard.show_more', 'Show More')}
              </button>
            </div>

            {/* Monthly Earnings Chart */}
            {showChart && (
              <div className="mt-4 border-t border-border/40 pt-6">
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-6 text-center">{t('tech.dashboard.monthly_earnings_this_year', 'Monthly Earnings (This Year)')}</h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyEarnings} margin={{ top: 20, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="month" stroke="var(--color-muted-foreground)" fontSize={10} tickLine={false} axisLine={false} />
                      <YAxis stroke="var(--color-muted-foreground)" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(value) => `₹${value / 1000}k`} />
                      <Bar
                        dataKey="income"
                        fill="var(--color-primary)"
                        radius={[4, 4, 0, 0]}
                        barSize={40}
                        label={{
                          position: 'top',
                          fill: 'var(--color-foreground)',
                          fontSize: 14,
                          fontWeight: 'bold',
                          formatter: (value: number) => `₹${value / 1000}k`
                        }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          {/* Bookings dispatcher feed */}
          <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
            <div className="flex justify-between items-center border-b border-border/40 pb-3">
              <h3 className="font-luxury text-[11px] font-black tracking-widest">{t('tech.dashboard.assigned_dispatches')}</h3>
              <Link
                to="/technician/profile"
                className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground hover:text-primary transition flex items-center gap-1"
              >
                {t('tech.dashboard.view_full_profile')} <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            {loading ? (
              <div className="flex justify-center p-6">
                <div className="w-5 h-5 border-2 border-muted border-t-foreground rounded-full animate-spin"></div>
              </div>
            ) : activeJobs.length > 0 ? (
              <div className="flex flex-col gap-3">
                {activeJobs.map((b) => (
                  <div key={b.id} className="p-4 bg-muted border border-border/60 flex flex-col sm:flex-row justify-between sm:items-center gap-4 hover:border-foreground/30 transition">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-xs uppercase tracking-wider capitalize">{t(`category.${b.category}`, b.category)} {t('tech.dashboard.repair', 'Repair')} #{b.id}</h4>
                        <span className="text-[8px] bg-foreground text-background font-bold px-2 py-0.5 uppercase tracking-wider">
                          {b.status}
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground font-medium mt-1 leading-normal max-w-md">
                        {t('tech.dashboard.details', 'Details:')} {b.issue || t('tech.dashboard.no_desc', 'No description provided.')}
                      </p>
                      <p className="text-[10px] text-muted-foreground font-bold flex items-center gap-1 mt-1.5">
                        <Clock className="w-3 h-3" /> {t('tech.dashboard.scheduled', 'Scheduled:')} {b.scheduled_time}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto flex-wrap">
                      <button
                        onClick={() => navigate(`/technician/job-execution?id=${b.id}&type=${encodeURIComponent(b.category)}&desc=${encodeURIComponent(b.issue || 'Service dispatch interaction')}&price=${encodeURIComponent(b.payment_amount ? '₹' + b.payment_amount : '₹450')}`)}
                        className="bg-primary text-primary-foreground font-black text-[10px] uppercase tracking-wider py-2.5 px-4 rounded-lg shadow hover:bg-primary/90 transition active:scale-95 flex items-center gap-1"
                      >
                        <span>⚡ Open Job Desk</span>
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(b.id, 'completed')}
                        className="bg-foreground text-background font-bold text-[10px] uppercase tracking-wider py-2.5 px-4 rounded-lg hover:bg-foreground/90 transition"
                      >
                        {t('tech.dashboard.complete_fix', 'Complete Fix')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center p-8 text-muted-foreground border border-dashed border-border/60 flex flex-col items-center">
                <Wrench className="w-8 h-8 mb-2 opacity-30" />
                <p className="font-bold text-xs uppercase tracking-wider">{t('tech.dashboard.no_active_dispatches')}</p>
                <p className="text-[10px] mt-0.5">{t('tech.dashboard.new_bookings_desc')}</p>
              </div>
            )}
          </div>

        </div>

      </div>
    </SidebarLayout>
  )
}
