import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import SidebarLayout from '@/components/common/SidebarLayout'
import { useAuthStore } from '@/store/authStore'
import { useLiveLocation } from '@/lib/location'
import {
  ShieldCheck, Star, CheckCircle, Wrench, Camera, Award, Calendar,
  Clock, MessageSquare, TrendingUp, MapPin, Globe, Package, Zap,
  ThumbsUp, Users, Shield, Heart, ChevronRight, ChevronLeft,
  BadgeCheck, Timer, BarChart3, DollarSign, Target, Sparkles,
  Phone, Mail, BriefcaseBusiness, Languages, CircleDot, ArrowUpRight
} from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts'

// ─── Static Data ────────────────────────────────────────────────────────────

const SKILLS = ['Plumbing', 'Pipe Repair', 'Drain Cleaning', 'Installations']

const CERTIFICATIONS = [
  'E KYC ',
  'Electrician State License',
  'Plumbing ISO Standard Cert'
]





const PORTFOLIO_PROJECTS = [
  { id: 1, title: 'Complete Kitchen Plumbing Overhaul', category: 'Plumbing', description: 'Full pipe replacement and modern fixture installation for a 3BHK apartment', outcome: 'Zero leaks after 12 months, client saved ₹15K on water bills', rating: 5.0 },
  { id: 2, title: 'Bathroom Fixture Upgrades', category: 'Plumbing', description: 'Installed luxury rain showers and smart toilets in 3 bathrooms', outcome: 'Modernized look with 35% less water consumption', rating: 4.9 },
  { id: 3, title: 'Main Line Leak Repair', category: 'Plumbing', description: 'Resolved critical underground water line leak causing yard flooding', outcome: 'Fixed within 2 hours, yard fully restored', rating: 5.0 },
  { id: 4, title: 'Commercial Restroom Renovation', category: 'Plumbing', description: 'Complete plumbing setup for an office building with 15 toilets and sinks', outcome: 'Completed 2 days ahead of schedule, zero defects', rating: 4.8 },
  { id: 5, title: 'Water Heater Replacement', category: 'Plumbing', description: 'Replaced outdated geyser with energy-efficient heat pump system', outcome: '50% reduction in electricity for hot water', rating: 5.0 },
  { id: 6, title: 'Whole House Repiping', category: 'Plumbing', description: 'Upgraded old galvanized pipes to modern PEX for a 30-year-old home', outcome: 'Significantly improved water pressure and quality', rating: 4.9 },
]

const REVIEWS = [
  { id: 1, name: 'Priya Sharma', rating: 5, punctuality: 5, quality: 5, communication: 5, comment: 'Exceptional service! Ramesh arrived on time, diagnosed the issue quickly, and fixed it perfectly. Highly professional and courteous.', date: '2 days ago', service: 'Plumbing' },
  { id: 2, name: 'Amit Patel', rating: 5, punctuality: 5, quality: 5, communication: 4, comment: 'Outstanding work on our bathroom pipes. Very knowledgeable and explained the leak clearly. Will definitely hire again.', date: '1 week ago', service: 'Plumbing' },
  { id: 3, name: 'Sneha Reddy', rating: 4, punctuality: 4, quality: 5, communication: 5, comment: 'Great quality of work on the kitchen sink. Took a bit longer than expected but the result was perfect. Very communicative throughout.', date: '2 weeks ago', service: 'Plumbing' },
  { id: 4, name: 'Vikram Singh', rating: 5, punctuality: 5, quality: 5, communication: 5, comment: 'Best plumber I have ever hired. Fixed a complex water pressure issue that 3 other plumbers couldn\'t solve.', date: '3 weeks ago', service: 'Plumbing' },
  { id: 5, name: 'Meera Nair', rating: 5, punctuality: 5, quality: 4, communication: 5, comment: 'Very reliable and honest. Gave accurate estimates and delivered on time. Recommended to all my neighbors.', date: '1 month ago', service: 'Plumbing' },
]



const WEEKLY_EARNINGS = [
  { day: 'Mon', income: 2800 },
  { day: 'Tue', income: 3400 },
  { day: 'Wed', income: 1900 },
  { day: 'Thu', income: 4100 },
  { day: 'Fri', income: 3200 },
  { day: 'Sat', income: 5100 },
  { day: 'Sun', income: 2200 },
]

const MONTHLY_JOBS = [
  { month: 'Jan', jobs: 18 },
  { month: 'Feb', jobs: 22 },
  { month: 'Mar', jobs: 25 },
  { month: 'Apr', jobs: 20 },
  { month: 'May', jobs: 28 },
  { month: 'Jun', jobs: 32 },
]

const SATISFACTION_TREND = [
  { month: 'Jan', score: 4.7 },
  { month: 'Feb', score: 4.8 },
  { month: 'Mar', score: 4.85 },
  { month: 'Apr', score: 4.9 },
  { month: 'May', score: 4.92 },
  { month: 'Jun', score: 4.95 },
]



const EQUIPMENT_USED = [
  'Fluke Multimeter', 'Pipe Inspection Camera', 'Thermal Imaging Scanner',
  'Pressure Gauge Set', 'Leak Detection Kit', 'Smart Level Pro'
]

const LANGUAGES = ['English', 'Hindi', 'Kannada', 'Telugu']

const JOB_HISTORY = [
  { client: 'Priya S.', service: 'Kitchen Plumbing', date: 'Jul 20, 2026', amount: 2400 },
  { client: 'Amit P.', service: 'Toilet Repair', date: 'Jul 18, 2026', amount: 4500 },
  { client: 'Sneha R.', service: 'Pipe Leak Fix', date: 'Jul 15, 2026', amount: 1800 },
  { client: 'Vikram S.', service: 'Drain Unblocking', date: 'Jul 12, 2026', amount: 6200 },
  { client: 'Meera N.', service: 'Water Heater Repair', date: 'Jul 10, 2026', amount: 1200 },
  { client: 'Rahul K.', service: 'Faucet Installation', date: 'Jul 08, 2026', amount: 800 },
  { client: 'Anita B.', service: 'Shower Fitting', date: 'Jul 05, 2026', amount: 3500 },
  { client: 'Kiran D.', service: 'Valve Replacement', date: 'Jul 02, 2026', amount: 1500 },
  { client: 'Suresh M.', service: 'Water Tank Cleaning', date: 'Jun 28, 2026', amount: 2500 },
  { client: 'Neha V.', service: 'Bathroom Fitting', date: 'Jun 25, 2026', amount: 4200 },
  { client: 'Gaurav T.', service: 'Sewer Line Check', date: 'Jun 21, 2026', amount: 1800 },
]

const ACHIEVEMENTS = [
  { title: '100+ Jobs Completed', icon: Target, unlocked: true },
  { title: '50 Five-Star Reviews', icon: Star, unlocked: true },
  { title: '30-Day Streak', icon: Zap, unlocked: true },
  { title: 'Top 10% Earner', icon: TrendingUp, unlocked: true },
  { title: '500 Jobs Milestone', icon: Award, unlocked: false },
  { title: 'Zero Complaints Month', icon: ThumbsUp, unlocked: true },
]

// ─── Tab Navigation ─────────────────────────────────────────────────────────

const PROFILE_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'metrics', label: 'Metrics' },
  { id: 'credentials', label: 'Credentials' },
] as const

type TabId = (typeof PROFILE_TABS)[number]['id']

// ─── Component ──────────────────────────────────────────────────────────────

export default function TechnicianProfile() {
  const { t } = useTranslation()
  const { user } = useAuthStore()
  const { location } = useLiveLocation()
  const [activeTab, setActiveTab] = useState<TabId>('overview')
  const [portfolioIndex, setPortfolioIndex] = useState(0)
  const [showAllJobs, setShowAllJobs] = useState(false)

  const totalEarnings = WEEKLY_EARNINGS.reduce((acc, d) => acc + d.income, 0)
  const avgRating = REVIEWS.reduce((a, r) => a + r.rating, 0) / REVIEWS.length

  return (
    <SidebarLayout>
      <div className="flex flex-col gap-8 max-w-4xl mx-auto">

        {/* Page Header */}
        <div className="text-center py-6 border-b border-border/40 max-w-xl mx-auto flex flex-col gap-2">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">{t('tech.profile.portal_title')}</span>
          <h1 className="font-luxury text-3xl font-black text-foreground">{t('tech.profile.title')}</h1>
          <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
            {t('tech.profile.subtitle')}
          </p>
        </div>

        {/* User Card */}
        <div className="bg-card border border-border/60 p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex gap-4 items-center">
            <div className="w-14 h-14 bg-muted/60 flex items-center justify-center text-foreground shrink-0">
              <Wrench className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider">{user?.displayName || 'Technician'}</h2>
              <p className="text-[10px] text-muted-foreground mt-0.5">{user?.email || 'tech@fixit.com'}</p>
              <div className="flex items-center gap-2 mt-1.5">
                <span className="text-[8px] bg-foreground text-background px-2 py-0.5 font-bold flex items-center gap-1 max-w-max uppercase tracking-wider">
                  <ShieldCheck className="w-3 h-3" /> {t('tech.profile.skill_verified')}
                </span>
                <span className="text-[8px] bg-accent text-accent-foreground px-2 py-0.5 font-bold flex items-center gap-1 max-w-max uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" /> {t('tech.profile.featured_pro')}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className="text-[8px] uppercase font-bold tracking-[0.2em] bg-foreground text-background px-3 py-1.5 capitalize">
              {t('tech.profile.role')}
            </span>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-semibold">
              <MapPin className="w-3 h-3" /> {location}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-semibold">
              <Languages className="w-3 h-3" /> {LANGUAGES.join(', ')}
            </div>
          </div>
        </div>

        {/* Rating & Stats */}
        <div className="bg-card border border-border/60 p-6 flex flex-col gap-5">
          <h3 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">{t('tech.profile.performance_stats')}</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs text-muted-foreground font-semibold">
            <div className="flex flex-col gap-1">
              <span>{t('tech.profile.rating_score')}</span>
              <span className="text-foreground font-bold flex items-center gap-0.5 text-sm">
                <Star className="w-3.5 h-3.5 fill-accent text-accent" /> {avgRating.toFixed(2)}
              </span>
            </div>
            <div className="flex flex-col gap-1 border-l border-border/40 pl-4">
              <span>{t('tech.profile.total_repairs')}</span>
              <span className="text-foreground font-bold text-sm">142 {t('tech.profile.dispatches')}</span>
            </div>
            <div className="flex flex-col gap-1 border-l border-border/40 pl-4">
              <span>{t('tech.profile.hourly_rate')}</span>
              <span className="text-foreground font-bold text-sm">₹500 / Hr</span>
            </div>
            <div className="flex flex-col gap-1 border-l border-border/40 pl-4">
              <span>{t('tech.profile.completion_rate')}</span>
              <span className="text-foreground font-bold text-sm">98.6%</span>
            </div>
          </div>

          {/* Quick Stats Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="bg-muted border border-border/60 p-3 flex flex-col gap-0.5">
              <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">{t('tech.profile.avg_response')}</span>
              <span className="text-sm font-bold text-foreground flex items-center gap-1"><Timer className="w-3.5 h-3.5 text-accent" /> 8 min</span>
            </div>
            <div className="bg-muted border border-border/60 p-3 flex flex-col gap-0.5">
              <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">{t('tech.profile.on_time_rate')}</span>
              <span className="text-sm font-bold text-foreground flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-accent" /> 96.2%</span>
            </div>
            <div className="bg-muted border border-border/60 p-3 flex flex-col gap-0.5">
              <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">{t('tech.profile.repeat_clients')}</span>
              <span className="text-sm font-bold text-foreground flex items-center gap-1"><Heart className="w-3.5 h-3.5 text-accent" /> 34</span>
            </div>
            <div className="bg-muted border border-border/60 p-3 flex flex-col gap-0.5">
              <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">{t('tech.profile.response_rate')}</span>
              <span className="text-sm font-bold text-foreground flex items-center gap-1"><MessageSquare className="w-3.5 h-3.5 text-accent" /> 99.1%</span>
            </div>
          </div>
        </div>

        {/* Skills / Service Categories */}
        <div className="flex flex-col gap-4 border-t border-border/40 pt-8">
          <h3 className="font-luxury text-sm font-black tracking-widest">{t('tech.profile.skills_categories')}</h3>
          <div className="flex flex-wrap gap-2">
            {SKILLS.map((skill) => (
              <span
                key={skill}
                className="text-[8px] font-bold uppercase tracking-wider bg-muted border border-border/60 px-3 py-1.5 text-muted-foreground"
              >
                {t(`tech.profile.${skill.toLowerCase().replace(/ /g, '_')}`, skill)}
              </span>
            ))}
          </div>
        </div>

        {/* Certifications */}
        <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
          <h3 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">{t('tech.profile.verifications')}</h3>
          <div className="flex flex-col gap-3 text-xs font-semibold text-muted-foreground">
            {CERTIFICATIONS.map((cert) => {
              let key = cert.trim().toLowerCase().replace(/ /g, '_');
              if (key.includes('ekyc') || key.includes('e_kyc')) key = 'ekyc';
              if (key.includes('state_license')) key = 'state_license';
              if (key.includes('iso')) key = 'iso_cert';
              return (
              <div key={cert} className="flex items-center gap-2 p-3 bg-muted border border-border/60">
                <CheckCircle className="w-4 h-4 text-green-600" /> {t(`tech.profile.${key}`, cert)}
              </div>
            )})}
          </div>
        </div>

        {/* ─── TAB NAVIGATION ─────────────────────────────────────────── */}
        <div className="border-t border-border/40 pt-8">
          <div className="flex flex-col gap-2 mb-6">
            <h3 className="font-luxury text-sm font-black tracking-widest">Detailed Profile</h3>
            <p className="text-[10px] text-muted-foreground font-semibold">Explore portfolio, expertise, availability, reviews, and more.</p>
          </div>

          {/* Tab Buttons */}
          <div className="flex flex-wrap gap-1.5 border-b border-border/40 pb-3 mb-6">
            {PROFILE_TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`text-[9px] font-bold uppercase tracking-[0.15em] px-3 py-2 transition-all ${
                  activeTab === tab.id
                    ? 'bg-foreground text-background'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80 border border-border/60'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* ─── TAB: OVERVIEW ────────────────────────────────────────── */}
          {activeTab === 'overview' && (
            <div className="flex flex-col gap-6">
              {/* Achievement Milestones */}
              <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
                <h4 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">Achievement Milestones</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {ACHIEVEMENTS.map((a) => (
                    <div key={a.title} className={`p-3 border flex flex-col items-center gap-2 text-center ${a.unlocked ? 'bg-muted border-border/60' : 'bg-muted/30 border-border/30 opacity-50'}`}>
                      <a.icon className={`w-5 h-5 ${a.unlocked ? 'text-accent' : 'text-muted-foreground'}`} />
                      <span className="text-[9px] font-bold uppercase tracking-wider text-foreground">{a.title}</span>
                      <span className={`text-[8px] font-bold uppercase tracking-wider px-2 py-0.5 ${a.unlocked ? 'bg-foreground text-background' : 'bg-muted-foreground/30 text-muted-foreground'}`}>
                        {a.unlocked ? 'Unlocked' : 'Locked'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Job History */}
              <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
                <h4 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">Recent Job History</h4>
                <div className="flex flex-col gap-2">
                  {(showAllJobs ? JOB_HISTORY : JOB_HISTORY.slice(0, 5)).map((job, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-muted border border-border/60 text-xs font-semibold">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-foreground">{job.service}</span>
                        <span className="text-[10px] text-muted-foreground">{job.client} · {job.date}</span>
                      </div>
                      <span className="text-foreground font-bold">₹{job.amount.toLocaleString()}</span>
                    </div>
                  ))}
                  
                  {JOB_HISTORY.length > 5 && (
                    <button 
                      onClick={() => setShowAllJobs(!showAllJobs)}
                      className="mt-2 py-2 text-[10px] font-bold uppercase tracking-widest border border-border/60 text-muted-foreground hover:bg-foreground hover:text-background transition-colors"
                    >
                      {showAllJobs ? 'Show Less' : 'Show More'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}



          {/* ─── TAB: REVIEWS ─────────────────────────────────────────── */}
          {activeTab === 'reviews' && (
            <div className="flex flex-col gap-6">
              {/* Rating Breakdown */}
              <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
                <h4 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">Rating Breakdown</h4>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="flex flex-col items-center gap-1 p-4 bg-muted border border-border/60">
                    <span className="text-2xl font-bold text-foreground">{avgRating.toFixed(1)}</span>
                    <div className="flex items-center gap-0.5">
                      {[1,2,3,4,5].map((s) => (
                        <Star key={s} className={`w-3 h-3 ${s <= Math.round(avgRating) ? 'fill-accent text-accent' : 'text-border'}`} />
                      ))}
                    </div>
                    <span className="text-[9px] text-muted-foreground font-bold">{REVIEWS.length} reviews</span>
                  </div>
                  <div className="col-span-3 flex flex-col gap-2">
                    {[
                      { label: 'Punctuality', score: 4.8 },
                      { label: 'Quality of Work', score: 4.9 },
                      { label: 'Communication', score: 4.8 },
                      { label: 'Value for Money', score: 4.7 },
                    ].map((metric) => (
                      <div key={metric.label} className="flex items-center gap-3 text-xs">
                        <span className="w-28 text-muted-foreground font-semibold">{metric.label}</span>
                        <div className="flex-1 h-1.5 bg-border/60 overflow-hidden">
                          <div className="h-full bg-accent" style={{ width: `${(metric.score / 5) * 100}%` }} />
                        </div>
                        <span className="font-bold text-foreground w-8 text-right">{metric.score}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Individual Reviews */}
              <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
                <h4 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">Customer Reviews</h4>
                <div className="flex flex-col gap-3">
                  {REVIEWS.map((review) => (
                    <div key={review.id} className="bg-muted border border-border/60 p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 bg-card border border-border/40 flex items-center justify-center shrink-0">
                            <Users className="w-4 h-4 text-muted-foreground" />
                          </div>
                          <div>
                            <span className="text-xs font-bold text-foreground">{review.name}</span>
                            <div className="flex items-center gap-1">
                              <span className="text-[9px] text-muted-foreground font-semibold">{review.date}</span>
                              <span className="text-[8px] bg-card border border-border/40 px-1.5 py-0.5 font-bold text-muted-foreground uppercase tracking-wider">{review.service}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5">
                          {[1,2,3,4,5].map((s) => (
                            <Star key={s} className={`w-3 h-3 ${s <= review.rating ? 'fill-accent text-accent' : 'text-border'}`} />
                          ))}
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-foreground font-medium leading-relaxed">{review.comment}</p>
                      <div className="flex items-center gap-3 text-[9px] font-bold text-muted-foreground">
                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Punctuality: {review.punctuality}/5</span>
                        <span className="flex items-center gap-1"><Wrench className="w-3 h-3" /> Quality: {review.quality}/5</span>
                        <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" /> Comms: {review.communication}/5</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ─── TAB: METRICS ─────────────────────────────────────────── */}
          {activeTab === 'metrics' && (
            <div className="flex flex-col gap-6">
              {/* Earnings Dashboard */}
              <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-border/40 pb-3">
                  <h4 className="font-luxury text-[11px] font-black tracking-widest">Earnings Dashboard</h4>
                  <span className="text-[9px] font-bold uppercase tracking-wider bg-foreground text-background px-2.5 py-1 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" /> +18.2% This Week
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-muted border border-border/60 p-3 flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">This Week</span>
                    <span className="text-lg font-bold text-foreground">₹{totalEarnings.toLocaleString()}</span>
                  </div>
                  <div className="bg-muted border border-border/60 p-3 flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">This Month</span>
                    <span className="text-lg font-bold text-foreground">₹86,400</span>
                  </div>
                  <div className="bg-muted border border-border/60 p-3 flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">Total (YTD)</span>
                    <span className="text-lg font-bold text-foreground">₹5,42,000</span>
                  </div>
                  <div className="bg-muted border border-border/60 p-3 flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">Avg Per Job</span>
                    <span className="text-lg font-bold text-foreground">₹3,817</span>
                  </div>
                </div>
                <div className="h-44 w-full mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={WEEKLY_EARNINGS}>
                      <XAxis dataKey="day" stroke="var(--color-muted-foreground)" fontSize={9} />
                      <YAxis stroke="var(--color-muted-foreground)" fontSize={9} />
                      <Tooltip />
                      <Area type="monotone" dataKey="income" name="Income (₹)" stroke="var(--color-primary)" fill="var(--color-primary)" fillOpacity={0.08} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Performance Metrics */}
              <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
                <h4 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">Performance Metrics</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-muted border border-border/60 p-4 flex flex-col items-center gap-1">
                    <Target className="w-5 h-5 text-accent" />
                    <span className="text-lg font-bold text-foreground">98.6%</span>
                    <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground text-center">Completion Rate</span>
                  </div>
                  <div className="bg-muted border border-border/60 p-4 flex flex-col items-center gap-1">
                    <Clock className="w-5 h-5 text-accent" />
                    <span className="text-lg font-bold text-foreground">96.2%</span>
                    <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground text-center">On-Time</span>
                  </div>
                  <div className="bg-muted border border-border/60 p-4 flex flex-col items-center gap-1">
                    <ThumbsUp className="w-5 h-5 text-accent" />
                    <span className="text-lg font-bold text-foreground">99.1%</span>
                    <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground text-center">Satisfaction</span>
                  </div>
                  <div className="bg-muted border border-border/60 p-4 flex flex-col items-center gap-1">
                    <Heart className="w-5 h-5 text-accent" />
                    <span className="text-lg font-bold text-foreground">24%</span>
                    <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground text-center">Repeat Rate</span>
                  </div>
                </div>
              </div>

              {/* Customer Satisfaction Trend */}
              <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
                <h4 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">Satisfaction Trend (6 Months)</h4>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={SATISFACTION_TREND}>
                      <XAxis dataKey="month" stroke="var(--color-muted-foreground)" fontSize={9} />
                      <YAxis domain={[4.5, 5]} stroke="var(--color-muted-foreground)" fontSize={9} />
                      <Tooltip />
                      <Area type="monotone" dataKey="score" name="Rating" stroke="var(--color-accent)" fill="var(--color-accent)" fillOpacity={0.1} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Monthly Jobs Chart */}
              <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
                <h4 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">Monthly Job Volume</h4>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={MONTHLY_JOBS}>
                      <XAxis dataKey="month" stroke="var(--color-muted-foreground)" fontSize={9} />
                      <YAxis stroke="var(--color-muted-foreground)" fontSize={9} />
                      <Tooltip />
                      <Bar dataKey="jobs" name="Jobs" fill="var(--color-primary)" radius={[0, 0, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* ─── TAB: CREDENTIALS ─────────────────────────────────────── */}
          {activeTab === 'credentials' && (
            <div className="flex flex-col gap-6">
              {/* Verified Badges */}
              <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
                <h4 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">Verified Badges</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { title: 'Background Check', status: 'Verified', icon: ShieldCheck, description: 'Police verification completed' },
                    { title: 'Insurance Coverage', status: 'Active', icon: Shield, description: '₹10L liability coverage' },
                    { title: 'Warranty Provider', status: 'Active', icon: BadgeCheck, description: '6-month service warranty' },
                    { title: 'Professional Member', status: 'Verified', icon: Award, description: 'Karnataka Plumbers Association' },
                  ].map((badge) => (
                    <div key={badge.title} className="bg-muted border border-border/60 p-4 flex items-start gap-3">
                      <div className="w-10 h-10 bg-card border border-border/40 flex items-center justify-center shrink-0">
                        <badge.icon className="w-5 h-5 text-green-600" />
                      </div>
                      <div className="flex flex-col gap-0.5 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-foreground">{badge.title}</span>
                          <span className="text-[8px] font-bold uppercase tracking-wider bg-foreground text-background px-2 py-0.5">{badge.status}</span>
                        </div>
                        <span className="text-[10px] text-muted-foreground font-semibold">{badge.description}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>





              {/* Communication Tools */}
              <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
                <h4 className="font-luxury text-[11px] font-black tracking-widest border-b border-border/40 pb-3">Communication & Quick Replies</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                  <div className="bg-muted border border-border/60 p-3 flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">Avg Reply Time</span>
                    <span className="text-sm font-bold text-foreground">3 min</span>
                  </div>
                  <div className="bg-muted border border-border/60 p-3 flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">Response Rate</span>
                    <span className="text-sm font-bold text-foreground">99.5%</span>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <span className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground">Quick Reply Templates</span>
                  {[
                    'I\'m on my way! ETA is approximately [X] minutes.',
                    'Thank you for booking. I\'ll confirm the appointment shortly.',
                    'The repair is complete. Please check and let me know if you need anything else.',
                    'I\'ll need to order a part. It will take 1-2 business days.',
                  ].map((template, i) => (
                    <div key={i} className="bg-muted border border-border/60 p-3 text-[11px] text-muted-foreground font-medium flex items-center gap-2">
                      <MessageSquare className="w-3.5 h-3.5 text-accent shrink-0" /> {template}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

        </div>

      </div>
    </SidebarLayout>
  )
}
