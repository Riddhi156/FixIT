import React, { useState } from 'react'
import {
  User,
  Languages,
  Bell,
  CalendarCheck,
  Check
} from 'lucide-react'
import SidebarLayout from '@/components/common/SidebarLayout'
import { useAuthStore } from '@/store/authStore'
import { useTranslation } from 'react-i18next'

export default function TechnicianSettings() {
  const { t, i18n } = useTranslation()
  const { user } = useAuthStore()
  const lang = i18n.language || 'en'
  const setLang = (l: string) => i18n.changeLanguage(l)

  // Profile state
  const [name, setName] = useState(user?.displayName || '')
  const [phone, setPhone] = useState(user?.phone || '+91 9234861759')
  const [email, setEmail] = useState(user?.email || '')

  // Availability state
  const [acceptingJobs, setAcceptingJobs] = useState(true)
  const [startHour, setStartHour] = useState('09:00')
  const [endHour, setEndHour] = useState('18:00')

  // Notification states
  const [newJobNotif, setNewJobNotif] = useState(true)
  const [cancelNotif, setCancelNotif] = useState(true)
  const [payoutNotif, setPayoutNotif] = useState(true)

  return (
    <SidebarLayout>
      <div className="flex flex-col gap-8 max-w-5xl mx-auto">

        {/* Page Header */}
        <div className="text-center py-6 border-b border-border/40 max-w-xl mx-auto flex flex-col gap-2">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">{t('tech.settings.configuration')}</span>
          <h1 className="font-luxury text-3xl font-black text-foreground">{t('tech.settings.title')}</h1>
          <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
            {t('tech.settings.subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          <div className="lg:col-span-8 flex flex-col gap-6">

            {/* Availability */}
            <div className="bg-card border border-border/60 p-6 flex flex-col gap-5">
              <h3 className="font-luxury text-[11px] font-black tracking-widest flex items-center gap-2 border-b border-border/40 pb-3 uppercase">
                <CalendarCheck className="w-4 h-4" /> {t('tech.settings.availability')}
              </h3>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptingJobs}
                  onChange={(e) => setAcceptingJobs(e.target.checked)}
                  className="w-4 h-4 accent-primary cursor-pointer"
                />
                <div>
                  <p className="font-bold text-xs">{t('tech.settings.accepting_jobs')}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{t('tech.settings.accepting_jobs_desc')}</p>
                </div>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-semibold border-t border-border/40 pt-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">{t('tech.settings.working_hours_start')}</label>
                  <input
                    type="time"
                    value={startHour}
                    onChange={(e) => setStartHour(e.target.value)}
                    className="border border-border/60 bg-card p-3 focus:outline-none focus:border-foreground font-bold text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">{t('tech.settings.working_hours_end')}</label>
                  <input
                    type="time"
                    value={endHour}
                    onChange={(e) => setEndHour(e.target.value)}
                    className="border border-border/60 bg-card p-3 focus:outline-none focus:border-foreground font-bold text-xs"
                  />
                </div>
              </div>

              <button className="bg-foreground text-background font-bold py-3 px-6 hover:bg-foreground/90 transition text-[10px] uppercase tracking-[0.2em] self-start">
                {t('tech.settings.save_availability')}
              </button>
            </div>

            {/* Profile Details */}
            <div className="bg-card border border-border/60 p-6 flex flex-col gap-5">
              <h3 className="font-luxury text-[11px] font-black tracking-widest flex items-center gap-2 border-b border-border/40 pb-3 uppercase">
                <User className="w-4 h-4" /> {t('tech.settings.profile_details')}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-semibold">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">{t('tech.settings.display_name')}</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="border border-border/60 bg-card p-3 focus:outline-none focus:border-foreground font-bold text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">{t('tech.settings.contact_phone')}</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="border border-border/60 bg-card p-3 focus:outline-none focus:border-foreground font-bold text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">{t('tech.settings.email_address')}</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="border border-border/60 bg-card p-3 focus:outline-none focus:border-foreground font-bold text-xs"
                  />
                </div>
              </div>

              <button className="bg-foreground text-background font-bold py-3 px-6 hover:bg-foreground/90 transition text-[10px] uppercase tracking-[0.2em] self-start">
                {t('tech.settings.save_modifications')}
              </button>
            </div>

            {/* Notification Rules */}
            <div className="bg-card border border-border/60 p-6 flex flex-col gap-5">
              <h3 className="font-luxury text-[11px] font-black tracking-widest flex items-center gap-2 border-b border-border/40 pb-3 uppercase">
                <Bell className="w-4 h-4" /> {t('tech.settings.notification_rules')}
              </h3>

              <div className="flex flex-col gap-3.5 text-xs font-semibold">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newJobNotif}
                    onChange={(e) => setNewJobNotif(e.target.checked)}
                    className="w-4 h-4 accent-primary cursor-pointer"
                  />
                  <div>
                    <p className="font-bold">{t('tech.settings.new_job')}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{t('tech.settings.new_job_desc')}</p>
                  </div>
                </label>

                <label className="flex items-center gap-3 cursor-pointer border-t border-border/40 pt-3">
                  <input
                    type="checkbox"
                    checked={cancelNotif}
                    onChange={(e) => setCancelNotif(e.target.checked)}
                    className="w-4 h-4 accent-primary cursor-pointer"
                  />
                  <div>
                    <p className="font-bold">{t('tech.settings.cancel_job')}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{t('tech.settings.cancel_job_desc')}</p>
                  </div>
                </label>

                <label className="flex items-center gap-3 cursor-pointer border-t border-border/40 pt-3">
                  <input
                    type="checkbox"
                    checked={payoutNotif}
                    onChange={(e) => setPayoutNotif(e.target.checked)}
                    className="w-4 h-4 accent-primary cursor-pointer"
                  />
                  <div>
                    <p className="font-bold">{t('tech.settings.weekly_payout')}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{t('tech.settings.weekly_payout_desc')}</p>
                  </div>
                </label>
              </div>
            </div>

          </div>

          {/* Language sidebar */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
              <h3 className="font-luxury text-[11px] font-black tracking-widest flex items-center gap-2 border-b border-border/40 pb-3 uppercase">
                <Languages className="w-4 h-4" /> {t('settings.language', 'LANGUAGE SELECTOR')}
              </h3>
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => setLang('en')}
                  className={`w-full text-left p-3 border text-xs font-bold transition flex justify-between items-center ${
                    lang === 'en' ? 'bg-foreground text-background border-foreground' : 'bg-card border-border/60 hover:bg-muted'
                  }`}
                >
                  English {lang === 'en' && <Check className="w-3 h-3" />}
                </button>
                <button
                  onClick={() => setLang('hi')}
                  className={`w-full text-left p-3 border text-xs font-bold transition flex justify-between items-center ${
                    lang === 'hi' ? 'bg-foreground text-background border-foreground' : 'bg-card border-border/60 hover:bg-muted'
                  }`}
                >
                  हिन्दी (Hindi) {lang === 'hi' && <Check className="w-3 h-3" />}
                </button>
                <button
                  onClick={() => setLang('mr')}
                  className={`w-full text-left p-3 border text-xs font-bold transition flex justify-between items-center ${
                    lang === 'mr' ? 'bg-foreground text-background border-foreground' : 'bg-card border-border/60 hover:bg-muted'
                  }`}
                >
                  मराठी (Marathi) {lang === 'mr' && <Check className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </div>

        </div>

      </div>
    </SidebarLayout>
  )
}
