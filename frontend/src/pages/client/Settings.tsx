import React, { useState } from 'react'
import { 
  User, 
  Smartphone, 
  Mail, 
  Globe, 
  ShieldCheck, 
  CreditCard, 
  Check, 
  X,
  Languages,
  Sparkles,
  Bell
} from 'lucide-react'
import SidebarLayout from '@/components/common/SidebarLayout'
import { useAuthStore } from '@/store/authStore'
import { useTranslation } from 'react-i18next'



export default function Settings() {
  const { t, i18n } = useTranslation()
  const { user } = useAuthStore()
  const lang = i18n.language || 'en'
  const setLang = (l: string) => i18n.changeLanguage(l)
  
  // Profile state
  const [name, setName] = useState(user?.displayName || '')
  const [phone, setPhone] = useState(user?.phone || '+91 9234861759')
  const [email, setEmail] = useState(user?.email || '')
  
  // Notification states
  const [pushNotif, setPushNotif] = useState(true)
  const [smsNotif, setSmsNotif] = useState(false)
  const [emailNotif, setEmailNotif] = useState(true)

  // Subscription state
  const [currentPlan, setCurrentPlan] = useState('Basic Free')
  const [showPayModal, setShowPayModal] = useState(false)
  const [payLoading, setPayLoading] = useState(false)

  const handleUpgradePlan = () => {
    setPayLoading(true)
    setTimeout(() => {
      setCurrentPlan('Premium Care Pro')
      setShowPayModal(false)
      setPayLoading(false)
    }, 2000)
  }

  return (
    <SidebarLayout>
      <div className="flex flex-col gap-8 max-w-5xl mx-auto">
        
        {/* Page Header */}
        <div className="text-center py-6 border-b border-border/40 max-w-xl mx-auto flex flex-col gap-2">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">Configuration</span>
          <h1 className="font-luxury text-3xl font-black text-foreground">{t('settings.system_config', 'SYSTEM CONFIGURATION')}</h1>
          <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
            {t('settings.subtitle', 'Manage account configurations, payment subscriptions, and notification preferences.')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Configurations Forms */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            
            {/* Profile Config */}
            <div className="bg-card border border-border/60 p-6 flex flex-col gap-5">
              <h3 className="font-luxury text-[11px] font-black tracking-widest flex items-center gap-2 border-b border-border/40 pb-3 uppercase">
                <User className="w-4 h-4" /> {t('settings.manage_prefs', 'PROFILE DETAILS')}
              </h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-semibold">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">Display Name</label>
                  <input 
                    type="text" 
                    value={name} 
                    onChange={(e) => setName(e.target.value)}
                    className="border border-border/60 bg-card p-3 focus:outline-none focus:border-foreground font-bold text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">Contact Phone</label>
                  <input 
                    type="text" 
                    value={phone} 
                    onChange={(e) => setPhone(e.target.value)}
                    className="border border-border/60 bg-card p-3 focus:outline-none focus:border-foreground font-bold text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">Email Address</label>
                  <input 
                    type="email" 
                    value={email} 
                    onChange={(e) => setEmail(e.target.value)}
                    className="border border-border/60 bg-card p-3 focus:outline-none focus:border-foreground font-bold text-xs"
                  />
                </div>
              </div>

              <button className="bg-foreground text-background font-bold py-3 px-6 hover:bg-foreground/90 transition text-[10px] uppercase tracking-[0.2em] self-start">
                {t('settings.manage_prefs', 'SAVE MODIFICATIONS')}
              </button>
            </div>

            {/* Notification Rules */}
            <div className="bg-card border border-border/60 p-6 flex flex-col gap-5">
              <h3 className="font-luxury text-[11px] font-black tracking-widest flex items-center gap-2 border-b border-border/40 pb-3 uppercase">
                <Bell className="w-4 h-4" /> {t('settings.notifications', 'NOTIFICATION RULES')}
              </h3>

              <div className="flex flex-col gap-3.5 text-xs font-semibold">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={pushNotif} 
                    onChange={(e) => setPushNotif(e.target.checked)}
                    className="w-4 h-4 accent-primary cursor-pointer"
                  />
                  <div>
                    <p className="font-bold">Web Push Notifications</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Receive alert updates on active technician dispatches in-app.</p>
                  </div>
                </label>

                <label className="flex items-center gap-3 cursor-pointer border-t border-border/40 pt-3">
                  <input 
                    type="checkbox" 
                    checked={smsNotif} 
                    onChange={(e) => setSmsNotif(e.target.checked)}
                    className="w-4 h-4 accent-primary cursor-pointer"
                  />
                  <div>
                    <p className="font-bold">SMS Text Dispatches</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Send direct tracking URLs and verification status updates to my phone.</p>
                  </div>
                </label>

                <label className="flex items-center gap-3 cursor-pointer border-t border-border/40 pt-3">
                  <input 
                    type="checkbox" 
                    checked={emailNotif} 
                    onChange={(e) => setEmailNotif(e.target.checked)}
                    className="w-4 h-4 accent-primary cursor-pointer"
                  />
                  <div>
                    <p className="font-bold">Monthly Invoices & Reports</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Receive complete PDF repair breakdowns and telemetry summary sheets.</p>
                  </div>
                </label>
              </div>
            </div>

          </div>

          {/* Languages & Subscription sidebar */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            
            {/* Language switch */}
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
                  onClick={() => setLang('es')}
                  className={`w-full text-left p-3 border text-xs font-bold transition flex justify-between items-center ${
                    lang === 'es' ? 'bg-foreground text-background border-foreground' : 'bg-card border-border/60 hover:bg-muted'
                  }`}
                >
                  Español (Spanish) {lang === 'es' && <Check className="w-3 h-3" />}
                </button>
              </div>
            </div>

            {/* Subscriptions */}
            <div className="bg-card border border-border/60 p-6 flex flex-col gap-5">
              <h3 className="font-luxury text-[11px] font-black tracking-widest flex items-center gap-2 border-b border-border/40 pb-3 uppercase">
                <CreditCard className="w-4 h-4" /> {t('settings.subscription_plan', 'ACTIVE SUBSCRIPTIONS')}
              </h3>
              
              <div className="p-4 bg-muted border border-border/60 text-xs font-semibold">
                <p className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">{t('dashboard.subscription', 'ACTIVE PLAN')}</p>
                <p className="text-sm font-black mt-1">{currentPlan}</p>
              </div>

              {currentPlan === 'Basic Free' && (
                <button
                  onClick={() => setShowPayModal(true)}
                  className="w-full bg-foreground text-background font-bold py-3 hover:bg-foreground/90 transition text-[10px] uppercase tracking-[0.2em] flex items-center justify-center gap-1"
                >
                  <Sparkles className="w-3 h-3" /> {t('settings.upgrade', 'UPGRADE PLAN')}
                </button>
              )}
            </div>

          </div>

        </div>

      </div>

      {/* RAZORPAY SANDBOX MEMBERSHIP MODAL */}
      {showPayModal && (
        <div className="fixed inset-0 bg-foreground/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border/60 w-full max-w-md overflow-hidden p-8 flex flex-col gap-6 relative">
            <button 
              type="button" 
              onClick={() => setShowPayModal(false)}
              className="absolute top-4 right-4 p-1.5 hover:bg-muted text-muted-foreground transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center pb-4 border-b border-border/40">
              <span className="text-[9px] uppercase font-bold tracking-[0.3em] text-muted-foreground">Razorpay Sandbox</span>
              <h4 className="font-luxury text-xl font-black mt-2 tracking-wider">UPGRADE SUBSCRIPTION</h4>
            </div>

            <div className="flex flex-col gap-4 text-xs font-semibold text-muted-foreground text-center">
              <p className="font-bold text-foreground">Premium Care Pro Plan</p>
              <p className="text-2xl font-serif font-black text-foreground">₹299 / Month</p>
              
              <div className="p-4 bg-muted border border-border/60 text-left leading-relaxed text-muted-foreground text-[10px]">
                <p>✓ 10% discount automatically applied to all professional technician dispatches.</p>
                <p className="mt-1">✓ Complete appliance warranty alerts & smart IoT leak detector diagnostics.</p>
              </div>
            </div>

            <button
              onClick={handleUpgradePlan}
              disabled={payLoading}
              className="w-full bg-foreground text-background font-bold py-3.5 hover:bg-foreground/90 transition flex items-center justify-center gap-2 text-[10px] uppercase tracking-[0.2em]"
            >
              {payLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-background border-t-transparent rounded-full animate-spin"></div>
                  Processing Razorpay Sandbox...
                </>
              ) : (
                "Authorize Sandbox Payment"
              )}
            </button>
          </div>
        </div>
      )}

    </SidebarLayout>
  )
}
