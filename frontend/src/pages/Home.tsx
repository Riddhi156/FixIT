import React, { useState, useEffect } from "react"
import { useNavigate, Link } from "react-router-dom"
import Navbar from "../components/common/Navbar"
import Footer from "../components/common/Footer"
import { ThreeDPhotoCarousel } from "@/components/ui/3d-carousel"
import { 
  Search, 
  MapPin, 
  ArrowRight, 
  Star, 
  ShieldCheck, 
  ChevronRight, 
  User, 
  Menu, 
  ShoppingBag,
  Globe,
  Sparkles,
  Wrench,
  PlusCircle,
  Activity,
  Settings
} from "lucide-react"
import { useTranslation } from "react-i18next"
import { motion, AnimatePresence } from 'framer-motion'
import { useLiveLocation } from "@/lib/location"

export default function Home() {
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')
  const { location: detectedLocation, loading: locationLoading } = useLiveLocation()
  const [languageDropdownOpen, setLanguageDropdownOpen] = useState(false)
  const { t, i18n } = useTranslation()


  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const query = searchQuery.toLowerCase()
    if (query.includes('plumb') || query.includes('leak') || query.includes('pipe') || query.includes('tap')) {
      navigate('/client/booking?category=plumbing')
    } else if (query.includes('elect') || query.includes('wire') || query.includes('switch') || query.includes('socket')) {
      navigate('/client/booking?category=electrical')
    } else if (query.includes('ac') || query.includes('air') || query.includes('hvac') || query.includes('cool')) {
      navigate('/client/booking?category=hvac')
    } else if (query.includes('carp') || query.includes('wood') || query.includes('mount') || query.includes('lock')) {
      navigate('/client/booking?category=handyman')
    } else if (query.includes('diagn') || query.includes('scan')) {
      navigate('/client/diagnose')
    } else {
      navigate('/client/booking')
    }
  }

  return (
    <div className="bg-[#FAF9F6] text-[#111111] min-h-screen font-sans pb-16 md:pb-0">
      
      {/* ── LUXURY BRAND HEADER (Gucci Style) ── */}
      <header className="border-b border-border/40 bg-[#FAF9F6] sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between relative">
          {/* Left: Brand & Location on Mobile; just Location on Desktop */}
          <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-4 text-[11px] sm:text-xs font-semibold tracking-wider sm:tracking-widest uppercase">
            <Link to="/" className="md:hidden font-luxury text-xl tracking-[0.22em] font-black text-black leading-tight">
              FIXIT
            </Link>
            <div className="flex items-center gap-1 text-[#111111]">
              <MapPin className="w-3.5 h-3.5 shrink-0 text-amber-800" />
              {locationLoading ? (
                <span className="animate-pulse">{t('home.detecting', 'Detecting...')}</span>
              ) : (
                <span className="truncate max-w-[150px] md:max-w-none">{detectedLocation}</span>
              )}
            </div>
          </div>

          {/* Center Logo (Desktop Only) */}
          <div className="hidden md:block absolute left-1/2 -translate-x-1/2 text-center">
            <Link to="/" className="font-luxury text-2xl md:text-3xl tracking-[0.25em] font-black text-black">
              FIXIT
            </Link>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            
            {/* Language Switcher */}
            <div className="relative">
              <button
                onClick={() => setLanguageDropdownOpen(!languageDropdownOpen)}
                className="hover:text-primary transition"
                title="Change language"
              >
                <Globe className="w-4.5 h-4.5 text-black" />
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
                      className="absolute right-0 mt-2 w-40 bg-white border border-border shadow-2xl rounded-2xl py-2 z-40 text-foreground"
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

            <Link to="/client/profile" className="hover:text-primary transition" title="Profile">
              <User className="w-4.5 h-4.5 text-black" />
            </Link>
            <Link to="/client/booking" className="hover:text-primary transition" title="Services Bag">
              <ShoppingBag className="w-4.5 h-4.5 text-black" />
            </Link>
          </div>
        </div>

        {/* Center Navigation Links (Desktop Only) */}
        <nav className="hidden md:block border-t border-border/30 bg-[#FAF9F6]">
          <div className="max-w-4xl mx-auto px-6 py-2.5 flex justify-center gap-12 text-xs font-bold tracking-[0.2em] uppercase text-black">
            <Link to="/client/diagnose" className="hover:text-primary transition whitespace-nowrap">{t('nav.ai_diagnosis', 'AI Diagnostics')}</Link>
            <Link to="/client/installations" className="hover:text-primary transition whitespace-nowrap">{t('nav.installations', 'Installations')}</Link>
            <Link to="/client/booking" className="hover:text-primary transition whitespace-nowrap">{t('nav.book_pro', 'Book Services')}</Link>
            <Link to="/client/home-health" className="hover:text-primary transition whitespace-nowrap">{t('nav.home_health', 'Home Health')}</Link>
            <Link to="/client/settings" className="hover:text-primary transition whitespace-nowrap">{t('nav.settings', 'Subscribe')}</Link>
          </div>
        </nav>
      </header>

      {/* ── LUXURY CAMPAIGN HERO (Gucci Style) ── */}
      <section className="relative h-[85vh] bg-[#eae4da] overflow-hidden flex flex-col justify-end items-center pb-16 px-6 border-b border-border/40">
        {/* Background campaign video loop */}
        <video
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover z-0 opacity-70"
        >
          <source src="/videos/Final Video.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-black/25 z-0" />

        <div className="relative z-10 text-center flex flex-col items-center gap-4 max-w-xl text-white">
          <span className="text-[10px] font-extrabold tracking-[0.3em] uppercase">{t('home.campaign')}</span>
          <h1 className="font-luxury text-4xl md:text-6xl font-black tracking-[0.2em] uppercase text-white leading-tight">
            {t('home.art_of_care')}
          </h1>
          <p className="text-xs md:text-sm font-semibold opacity-90 max-w-sm tracking-wider">
            {t('home.discover_desc')}
          </p>
          <Link
            to="/client/booking"
            className="border-2 border-white hover:bg-white hover:text-black transition text-white font-bold text-[10px] tracking-[0.2em] uppercase py-3.5 px-8 mt-2 rounded-none"
          >
            {t('home.discover_btn')}
          </Link>
        </div>
      </section>

      {/* ── CURATED SERVICE COLLECTIONS (Gucci Editorial) ── */}
      <section className="py-24 px-6 max-w-5xl mx-auto flex flex-col gap-12">
        <div className="text-center max-w-xl mx-auto flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">{t('home.curated_collections')}</span>
          <h2 className="font-luxury text-3xl font-black text-black">{t('home.individual_suites')}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          {/* Collection 1: Plumbing */}
          <div className="flex flex-col gap-4">
            <Link to="/client/booking?category=plumbing" className="overflow-hidden aspect-[4/5] bg-muted border border-border/40 relative group">
              <img 
                src="/Indian_plumber_repairing_toilet_…_202607212249.jpeg" 
                alt="The Plumbing Suite" 
                className="w-full h-full object-cover group-hover:scale-105 transition duration-700" 
              />
            </Link>
            <div className="flex flex-col items-center text-center gap-1.5 mt-2">
              <h4 className="font-luxury text-sm font-black tracking-[0.2em] text-black">{t('home.plumbing_suite')}</h4>
              <p className="text-[10px] text-muted-foreground font-semibold">{t('home.plumbing_desc')}</p>
              <Link to="/client/booking?category=plumbing" className="text-primary text-[10px] font-bold tracking-widest uppercase border-b border-primary pb-0.5 mt-1 hover:opacity-85">
                {t('home.explore_suite')}
              </Link>
            </div>
          </div>

          {/* Collection 2: Electrical */}
          <div className="flex flex-col gap-4">
            <Link to="/client/booking?category=electrical" className="overflow-hidden aspect-[4/5] bg-muted border border-border/40 relative group">
              <img 
                src="/Electrician_repairing_electrical…_2K_202607212254.jpeg" 
                alt="The Electrical Collection" 
                className="w-full h-full object-cover group-hover:scale-105 transition duration-700" 
              />
            </Link>
            <div className="flex flex-col items-center text-center gap-1.5 mt-2">
              <h4 className="font-luxury text-sm font-black tracking-[0.2em] text-black">{t('home.electrical_collection')}</h4>
              <p className="text-[10px] text-muted-foreground font-semibold">{t('home.electrical_desc')}</p>
              <Link to="/client/booking?category=electrical" className="text-primary text-[10px] font-bold tracking-widest uppercase border-b border-primary pb-0.5 mt-1 hover:opacity-85">
                {t('home.explore_collection')}
              </Link>
            </div>
          </div>

          {/* Collection 3: Climate */}
          <div className="flex flex-col gap-4">
            <Link to="/client/booking?category=hvac" className="overflow-hidden aspect-[4/5] bg-muted border border-border/40 relative group">
              <img 
                src="/Technician_repairing_wall-mounte…_2K_202607221418.jpg" 
                alt="Climate line" 
                className="w-full h-full object-cover group-hover:scale-105 transition duration-700" 
              />
            </Link>
            <div className="flex flex-col items-center text-center gap-1.5 mt-2">
              <h4 className="font-luxury text-sm font-black tracking-[0.2em] text-black">{t('home.climate_line')}</h4>
              <p className="text-[10px] text-muted-foreground font-semibold">{t('home.climate_desc')}</p>
              <Link to="/client/booking?category=hvac" className="text-primary text-[10px] font-bold tracking-widest uppercase border-b border-primary pb-0.5 mt-1 hover:opacity-85">
                {t('home.explore_line')}
              </Link>
            </div>
          </div>

          {/* Collection 4: Carpentry */}
          <div className="flex flex-col gap-4">
            <Link to="/client/booking?category=handyman" className="overflow-hidden aspect-[4/5] bg-muted border border-border/40 relative group">
              <img 
                src="/Carpenter_crafting_wooden_cabinet_2K_202607212258.jpeg" 
                alt="The Carpentry Cabinet" 
                className="w-full h-full object-cover group-hover:scale-105 transition duration-700" 
              />
            </Link>
            <div className="flex flex-col items-center text-center gap-1.5 mt-2">
              <h4 className="font-luxury text-sm font-black tracking-[0.2em] text-black">{t('home.carpentry_cabinet')}</h4>
              <p className="text-[10px] text-muted-foreground font-semibold">{t('home.carpentry_desc')}</p>
              <Link to="/client/booking?category=handyman" className="text-primary text-[10px] font-bold tracking-widest uppercase border-b border-primary pb-0.5 mt-1 hover:opacity-85">
                {t('home.explore_cabinet')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── RUNWAY ARCHIVE: 3D REPAIR CAROUSEL ── */}
      <section className="py-24 px-6 max-w-5xl mx-auto flex flex-col gap-10 border-t border-border/40 overflow-hidden">
        <div className="text-center max-w-xl mx-auto flex flex-col gap-2">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">{t('home.runway_highlights')}</span>
          <h3 className="font-luxury text-2xl font-black text-black">{t('home.repair_archive')}</h3>
          <p className="text-[10px] text-muted-foreground font-semibold">
            {t('home.carousel_desc')}
          </p>
        </div>
        <ThreeDPhotoCarousel />
      </section>

      {/* ── FIXIT CONCIERGE CLUB (Gucci Membership Style) ── */}
      <section className="py-24 px-6 bg-[#111111] text-white">
        <div className="max-w-4xl mx-auto flex flex-col items-center text-center gap-8">
          <div className="flex flex-col items-center gap-2">
            <span className="border border-white/20 text-white font-extrabold text-[9px] tracking-[0.3em] uppercase px-4 py-1">
              {t('home.concierge')}
            </span>
            <h3 className="font-luxury text-3xl md:text-5xl font-black tracking-[0.2em] text-white mt-4">
              {t('home.club_membership')}
            </h3>
          </div>

          <p className="text-xs text-gray-400 font-semibold max-w-xl leading-relaxed tracking-wider">
            {t('home.club_desc')}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-[10px] uppercase font-bold tracking-[0.2em] text-gray-400 w-full mt-4 border-t border-white/10 pt-8">
            <div>{t('home.discount')}</div>
            <div>{t('home.verified')}</div>
            <div>{t('home.zero_fees')}</div>
          </div>

          <Link
            to="/client/settings"
            className="bg-white hover:bg-transparent hover:text-white border-2 border-white text-black font-bold text-[10px] tracking-[0.25em] uppercase py-4 px-10 transition rounded-none mt-4 shadow-xl shadow-black/40"
          >
            {t('home.join_club')}
          </Link>
        </div>
      </section>


      {/* ── NATIVE ANDROID MOBILE BOTTOM NAVIGATION BAR ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-t border-border/40 py-2 px-1 shadow-[0_-4px_25px_rgba(0,0,0,0.1)] flex items-center justify-around">
        <Link to="/client/diagnose" className="flex flex-col items-center gap-1 text-[10px] font-extrabold tracking-wider text-[#111111] hover:text-primary transition">
          <Sparkles className="w-5 h-5 text-accent" />
          <span className="truncate max-w-[64px]">{t('nav.ai_diagnosis', 'AI Diagnosis')}</span>
        </Link>
        <Link to="/client/installations" className="flex flex-col items-center gap-1 text-[10px] font-extrabold tracking-wider text-[#111111] hover:text-primary transition">
          <Wrench className="w-5 h-5 text-accent" />
          <span className="truncate max-w-[64px]">{t('nav.installations', 'Installations')}</span>
        </Link>
        <Link to="/client/booking" className="flex flex-col items-center gap-1 text-[10px] font-black tracking-wider text-[#111111] hover:text-primary transition">
          <div className="p-2 bg-amber-800/10 rounded-full text-amber-900 shadow-sm -translate-y-1">
            <PlusCircle className="w-6 h-6 text-primary" />
          </div>
          <span className="truncate max-w-[64px] -mt-1">{t('nav.book_pro', 'Book Pro')}</span>
        </Link>
        <Link to="/client/home-health" className="flex flex-col items-center gap-1 text-[10px] font-extrabold tracking-wider text-[#111111] hover:text-primary transition">
          <Activity className="w-5 h-5 text-accent" />
          <span className="truncate max-w-[64px]">{t('nav.home_health', 'Home Health')}</span>
        </Link>
        <Link to="/client/settings" className="flex flex-col items-center gap-1 text-[10px] font-extrabold tracking-wider text-[#111111] hover:text-primary transition">
          <Settings className="w-5 h-5 text-accent" />
          <span className="truncate max-w-[64px]">{t('nav.settings', 'Subscribe')}</span>
        </Link>
      </nav>

      <Footer />
    </div>
  )
}
