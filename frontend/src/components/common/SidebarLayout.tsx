import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  MapPin,
  User,
  LogOut,
  Bell,
  Sun,
  Moon,
  ChevronDown,
  X,
  ShieldCheck,
  Star,
  Globe,
  LayoutDashboard,
  Sparkles,
  Wrench,
  PlusCircle,
  Activity,
  Briefcase,
  Settings
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '@/store/authStore'
import { useThemeStore } from '@/store/themeStore'
import { useLiveLocation } from '@/lib/location'

interface SidebarLayoutProps {
  children: React.ReactNode
}

export default function SidebarLayout({ children }: Readonly<SidebarLayoutProps>) {
  const { user, loginMock, logout } = useAuthStore()
  const { theme, toggleTheme } = useThemeStore()
  const { t, i18n } = useTranslation()
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notifications, setNotifications] = useState([
    { id: 1, title: `🛠️ ${t('notifications.booking_confirmed', 'Booking Confirmed')}`, message: t('notifications.booking_msg', 'Technician Rajesh will arrive at 10:00 AM.') },
    { id: 2, title: `💡 ${t('notifications.sensor_warning', 'Smart Sensor Warning')}`, message: t('notifications.sensor_msg', 'Energy overload threshold warnings flagged.') }
  ])
  const [languageDropdownOpen, setLanguageDropdownOpen] = useState(false)
  const [showLocationSelect, setShowLocationSelect] = useState(false)
  const { location: detectedLocation, loading: locationLoading } = useLiveLocation()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const handleNewNotification = (e: any) => {
      const detail = e.detail;
      setNotifications(prev => [{
        id: Date.now(),
        title: detail.title,
        message: detail.message
      }, ...prev]);
      setNotificationsOpen(true);
    };
    window.addEventListener('addNotification', handleNewNotification);
    return () => window.removeEventListener('addNotification', handleNewNotification);
  }, []);


  const getNavItems = () => {
    const isTechnicianRoute = location.pathname.startsWith('/technician')

    if (isTechnicianRoute) {
      return [
        { label: t('nav.pro_console', 'Pro Console'), path: '/technician/dashboard', icon: LayoutDashboard },
        { label: t('nav.available_jobs', 'Jobs'), path: '/technician/available-jobs', icon: Briefcase },
        { label: t('nav.my_profile', 'Profile'), path: '/technician/profile', icon: User },
        { label: t('nav.settings', 'Settings'), path: '/technician/settings', icon: Settings }
      ]
    }

    return [
      { label: t('nav.dashboard', 'Dashboard'), path: '/client/dashboard', icon: LayoutDashboard },
      { label: t('nav.ai_diagnosis', 'Diagnose'), path: '/client/diagnose', icon: Sparkles },
      { label: t('nav.book_pro', 'Book Pro'), path: '/client/booking', icon: PlusCircle, highlight: true },
      { label: t('nav.installations', 'INSTALLATIONS'), path: '/client/installations', icon: Wrench },
      { label: t('nav.home_health', 'Home Health'), path: '/client/home-health', icon: Activity },
      { label: t('nav.properties', 'Properties'), path: '/client/profile', icon: User },
      { label: t('nav.settings', 'Settings'), path: '/client/settings', icon: Settings }
    ]
  }

  const navItems = getNavItems()
  const mobileNavItems = navItems.slice(0, 5)

  const handleRoleChange = async (role: 'user' | 'technician') => {
    setProfileDropdownOpen(false)
    await loginMock(role)
    if (role === 'technician') navigate('/technician/dashboard')
    else navigate('/client/dashboard')
  }

  const handleLogout = async () => {
    setProfileDropdownOpen(false)
    await logout()
    navigate('/')
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans transition-colors duration-200 pb-16 md:pb-0">

      {/* ── LUXURY BRAND STICKY HEADER ── */}
      <header className="border-b border-border bg-background/95 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between relative">

          {/* Left Utilities: Brand Logo & Location Selector on mobile; just Location on desktop */}
          <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-4 eyebrow">
            <Link to="/" className="md:hidden font-luxury text-xl tracking-[0.22em] font-black text-foreground leading-tight">
              FIX<span className="text-accent">IT</span>
            </Link>
            <div className="flex items-center gap-1 text-foreground">
              <MapPin className="w-3.5 h-3.5 text-accent shrink-0" />
              {locationLoading ? (
                <span className="animate-pulse">Detecting...</span>
              ) : (
                <span className="truncate max-w-[150px] md:max-w-none">{detectedLocation}</span>
              )}
            </div>
          </div>

          {/* Center Brand Title (Desktop Only) */}
          <div className="hidden md:block absolute left-1/2 -translate-x-1/2 text-center">
            <Link to="/" className="font-luxury text-2xl tracking-[0.25em] font-black text-foreground">
              FIX<span className="text-accent">IT</span>
            </Link>
          </div>

          {/* Right Actions: Theme Toggle, Language, Notifications, Profile Dropdown */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">

            {/* Language Switcher */}
            <div className="relative">
              <button
                onClick={() => setLanguageDropdownOpen(!languageDropdownOpen)}
                className="p-1.5 rounded-full hover:bg-muted transition text-foreground"
                title="Change language"
              >
                <Globe className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {languageDropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setLanguageDropdownOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.2 }}
                      className="absolute right-0 mt-2 w-40 bg-popover border border-border shadow-xl rounded-lg py-2 z-40 text-popover-foreground"
                    >
                      <div className="px-4 py-1.5 text-[9px] font-bold text-muted-foreground uppercase tracking-widest bg-muted/50 my-1">
                        {t('nav.language')}
                      </div>
                      {[
                        { code: 'en', label: 'English' },
                        { code: 'hi', label: 'हिंदी (Hindi)' },
                        { code: 'mr', label: 'मराठी (Marathi)' },
                        { code: 'ta', label: 'தமிழ் (Tamil)' },
                        { code: 'te', label: 'తెలుగు (Telugu)' }
                      ].map((lang) => (
                        <button
                          key={lang.code}
                          onClick={() => {
                            i18n.changeLanguage(lang.code)
                            setLanguageDropdownOpen(false)
                          }}
                          className={`w-full text-left px-4 py-2 text-xs font-bold hover:bg-muted transition ${i18n.language === lang.code ? 'text-primary' : ''}`}
                        >
                          {lang.label}
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="p-1.5 rounded-full hover:bg-muted transition text-foreground"
              title="Toggle theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="p-1.5 rounded-full hover:bg-muted transition relative text-foreground"
              >
                <Bell className="w-4 h-4" />
                <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-accent rounded-full animate-pulse"></span>
              </button>

              <AnimatePresence>
                {notificationsOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setNotificationsOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.2 }}
                      className="absolute right-0 mt-2 w-80 bg-popover border border-border shadow-xl rounded-lg p-4 z-40 text-popover-foreground"
                    >
                      <h3 className="font-bold text-xs mb-3 uppercase tracking-wider">Notifications</h3>
                      <div className="flex flex-col gap-2 max-h-60 overflow-y-auto text-xs font-semibold text-muted-foreground">
                        {notifications.length === 0 ? (
                          <div className="text-center py-4 text-[10px] uppercase tracking-widest">{t('notifications.no_new', 'No new notifications')}</div>
                        ) : (
                          notifications.map(notif => (
                            <div key={notif.id} className="p-2 bg-muted/40 border border-border rounded-lg">
                              <p className="text-foreground">{notif.title}</p>
                              <p className="text-[10px] mt-0.5">{notif.message}</p>
                            </div>
                          ))
                        )}
                      </div>
                      {notifications.length > 0 && (
                        <div className="flex justify-end mt-3 border-t border-border pt-2">
                          <button
                            onClick={() => setNotifications([])}
                            className="text-[10px] font-bold text-red-500 hover:text-red-600 uppercase tracking-wider transition"
                          >
                            {t('notifications.clear_all', 'Clear All')}
                          </button>
                        </div>
                      )}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Dropdown */}
            {user && (
              <div className="relative">
                <button
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="flex items-center gap-1 hover:bg-muted p-1 rounded-full transition"
                >
                  <div className="w-7 h-7 bg-primary/10 rounded-full flex items-center justify-center text-primary shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                </button>

                <AnimatePresence>
                  {profileDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-30" onClick={() => setProfileDropdownOpen(false)} />
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="absolute right-0 mt-2 w-56 bg-popover border border-border shadow-xl rounded-lg py-2 z-40 text-popover-foreground"
                      >
                        <div className="px-4 py-2 border-b border-border">
                          <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Logged in as</p>
                          <p className="text-xs font-bold truncate mt-0.5">{user.displayName}</p>
                        </div>

                        <div className="px-4 py-1.5 text-[9px] font-bold text-muted-foreground uppercase tracking-widest bg-muted/50 my-1">
                          Select Sandbox Role
                        </div>

                        <button
                          onClick={() => handleRoleChange('user')}
                          className={`w-full text-left px-4 py-2 text-xs font-bold hover:bg-muted transition flex items-center justify-between ${user.role === 'user' ? 'text-primary' : ''}`}
                        >
                          Client Portal
                          {user.role === 'user' && <span className="w-1.5 h-1.5 bg-primary rounded-full" />}
                        </button>

                        <button
                          onClick={() => handleRoleChange('technician')}
                          className={`w-full text-left px-4 py-2 text-xs font-bold hover:bg-muted transition flex items-center justify-between ${user.role === 'technician' ? 'text-primary' : ''}`}
                        >
                          Technician Portal
                          {user.role === 'technician' && <span className="w-1.5 h-1.5 bg-primary rounded-full" />}
                        </button>

                        <div className="border-t border-border my-1" />

                        <button
                          onClick={handleLogout}
                          className="w-full text-left px-4 py-2 text-xs font-bold text-destructive hover:bg-destructive/10 transition flex items-center gap-1.5"
                        >
                          <LogOut className="w-3.5 h-3.5" /> Logout
                        </button>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>
            )}

          </div>
        </div>

        {/* Dynamic Centered Navigation Sub-Links (Desktop Only) */}
        <nav className="hidden md:block border-t border-border bg-secondary/40">
          <div className="max-w-5xl mx-auto px-6 py-3 flex justify-center gap-6 md:gap-8 text-xs font-bold uppercase tracking-wider text-foreground/80">
            {navItems.map((item) => {
              const isActive = location.pathname === item.path
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`transition whitespace-nowrap hover:text-accent ${isActive ? 'text-primary border-b-2 border-accent pb-0.5' : ''}`}
                >
                  {item.label}
                </Link>
              )
            })}
          </div>
        </nav>
      </header>

      {/* ── Main View Container ── */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 md:p-10 z-10">
        {children}
      </main>

      {/* ── NATIVE ANDROID MOBILE BOTTOM NAVIGATION BAR ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-md border-t border-border py-2 px-1 shadow-[0_-4px_25px_rgba(0,0,0,0.1)] flex items-center justify-around">
        {mobileNavItems.map((item) => {
          const isActive = location.pathname === item.path
          const Icon = item.icon
          const isHighlight = (item as any).highlight

          if (isHighlight) {
            return (
              <Link
                key={item.path}
                to={item.path}
                className="flex flex-col items-center gap-1 text-[10px] font-black uppercase tracking-wider text-foreground hover:text-primary transition"
              >
                <div className="p-2 bg-accent/20 rounded-full text-primary shadow-sm -translate-y-1">
                  <Icon className="w-6 h-6 text-primary" />
                </div>
                <span className="truncate max-w-[64px] -mt-1">{item.label}</span>
              </Link>
            )
          }

          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex flex-col items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider transition ${isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'text-primary' : 'text-accent'}`} />
              <span className="truncate max-w-[64px]">{item.label}</span>
            </Link>
          )
        })}
      </nav>

    </div>
  )
}
