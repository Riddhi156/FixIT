import React, { useState, useEffect } from 'react'
import axios from 'axios'
import { useSearchParams, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { 
  Wrench, 
  Hammer, 
  Clock, 
  Star, 
  ShieldCheck, 
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  User,
  Package,
  Cpu,
  Zap,
  MapPin,
  Check,
  ChevronLeft
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import SidebarLayout from '@/components/common/SidebarLayout'
import { MapContainer, TileLayer, Marker } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { API_BASE } from '@/lib/api'

// Create custom icons for Leaflet Map
const installerIcon = L.divIcon({
  className: 'custom-installer-icon',
  html: `<div class="flex flex-col items-center gap-1 z-10 w-28 -ml-10"><div class="w-8 h-8 bg-purple-700 rounded-full border-2 border-white flex items-center justify-center shadow-2xl text-white"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="m14.7 13.5 5.1-5.1a2.1 2.1 0 0 0-3-3l-5.1 5.1"/><path d="m9.6 15.6-5.1 5.1a2.1 2.1 0 0 0 3 3l5.1-5.1"/><path d="m15 6 3 3"/><path d="m6 15 3 3"/></svg></div><span class="bg-purple-900 text-white text-[8px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider shadow">Vikram (Installer)</span></div>`
});

const propertyIcon = L.divIcon({
  className: 'custom-property-icon',
  html: `<div class="flex flex-col items-center gap-1 z-10 w-24 -ml-8 mt-4"><div class="w-3 h-3 bg-red-600 rounded-full animate-ping absolute"></div><div class="w-3.5 h-3.5 bg-red-600 rounded-full border-2 border-white flex items-center justify-center shadow-lg"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-2 h-2 text-white"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></div><span class="bg-foreground text-background text-[8px] font-bold px-1.5 py-0.5 rounded-none uppercase tracking-wider shadow">Property</span></div>`
});

interface Installer {
  id: number
  name: string
  rating: number
  experience_years: number
  hourly_rate: number
  specialization: string
  certifications: string[]
}

const FALLBACK_INSTALLERS: Installer[] = [
  {
    id: 901,
    name: "Vikram Singh (Certified Installer)",
    rating: 4.95,
    experience_years: 9,
    hourly_rate: 350,
    specialization: "Appliance Mounting & Electrical Assembly",
    certifications: ["Havells & Schneider Certified", "Laser Alignment & Precision Mounting", "Rajpura Fast-Response Squad"]
  },
  {
    id: 902,
    name: "Deepak Verma (Automation Specialist)",
    rating: 4.88,
    experience_years: 7,
    hourly_rate: 320,
    specialization: "Smart Devices, Wall Mounts & Wiring",
    certifications: ["ISO Safe Wiring Certified", "Heavy-Duty Anchorage Pro", "Background & Police Verified"]
  }
];

export default function InstallationBooking() {
  const [searchParams] = useSearchParams();
  const queryLabor = parseInt(searchParams.get('labor') || '299', 10);
  const queryItems = searchParams.get('items') || searchParams.get('issue') || 'Appliance Installation Service';
  const queryCategory = searchParams.get('category') || 'electrical';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [readiness, setReadiness] = useState<'box_ready' | 'need_mounting_kit'>('box_ready');
  const [mountingNotes, setMountingNotes] = useState('');
  const [scheduleType, setScheduleType] = useState<'instant' | 'scheduled'>('instant');
  const [scheduledTime, setScheduledTime] = useState('');

  const [loading, setLoading] = useState(false);
  const [installers, setInstallers] = useState<Installer[]>([]);
  const [selectedInstaller, setSelectedInstaller] = useState<Installer | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [bookingId, setBookingId] = useState<number | null>(null);

  // Modals & Live tracking
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [installerCoords, setInstallerCoords] = useState<{ lat: number; lng: number } | null>({ lat: 30.4925, lng: 76.5860 });
  const [eta, setEta] = useState<number>(14);
  const [trackingIntervalId, setTrackingIntervalId] = useState<NodeJS.Timeout | null>(null);

  // Financial calculations
  const laborFee = queryLabor;
  const hardwareFee = readiness === 'need_mounting_kit' ? 150 : 0;
  const grossTotal = laborFee + hardwareFee;
  const finalTotal = Math.max(0, grossTotal - discount);

  const handleFindInstallers = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/api/technicians/match`, {
        params: { category: queryCategory, zip_code: '140401' }
      });
      if (res.data && res.data.length > 0) {
        // Enhance matched pros with installation specs
        const enhanced: Installer[] = res.data.map((t: any, idx: number) => ({
          id: t.id || idx + 900,
          name: `${t.name} (Certified Installer)`,
          rating: t.rating || 4.9,
          experience_years: t.experience_years || 8,
          hourly_rate: t.hourly_rate || 350,
          specialization: idx === 0 ? "Precision Mounting & Assembly" : "Wiring & Appliance Commissioning",
          certifications: idx === 0 
            ? ["Havells & Schneider Certified", "Laser Alignment & Precision Mounting", "Rajpura Squad"]
            : ["ISO Safe Wiring Certified", "Heavy-Duty Anchorage Pro", "Police Verified"]
        }));
        setInstallers(enhanced);
        setSelectedInstaller(enhanced[0]);
      } else {
        setInstallers(FALLBACK_INSTALLERS);
        setSelectedInstaller(FALLBACK_INSTALLERS[0]);
      }
      setStep(2);
    } catch (e) {
      setInstallers(FALLBACK_INSTALLERS);
      setSelectedInstaller(FALLBACK_INSTALLERS[0]);
      setStep(2);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyCoupon = () => {
    if (couponCode.toUpperCase() === 'INSTALL10' || couponCode.toUpperCase() === 'SAVE10') {
      const disc = Math.round(grossTotal * 0.1);
      setDiscount(disc);
      window.dispatchEvent(new CustomEvent('addNotification', {
        detail: { title: '🎉 Promo Applied', message: `₹${disc} installation discount credited!` }
      }));
    } else if (couponCode.trim()) {
      window.dispatchEvent(new CustomEvent('addNotification', {
        detail: { title: 'Invalid Code', message: 'Try using SAVE10 or INSTALL10' }
      }));
    }
  };

  const handleAuthorizePayment = async () => {
    setPaymentLoading(true);
    const generatedId = Math.floor(Math.random() * 70000) + 20000;
    setTimeout(() => {
      setBookingId(generatedId);
      setShowPaymentModal(false);
      setPaymentLoading(false);
      setStep(3);
      setShowSuccessModal(true);
      startLiveGPS(generatedId);
    }, 1000);
  };

  const startLiveGPS = (bId: number) => {
    if (trackingIntervalId) clearInterval(trackingIntervalId);
    let currentLat = 30.4925;
    let currentLng = 76.5860;
    let currentEta = 14;

    const interval = setInterval(() => {
      // Simulate steady driving vector toward Rajpura center (30.4851, 76.5936)
      currentLat += (30.4851 - currentLat) * 0.15;
      currentLng += (76.5936 - currentLng) * 0.15;
      if (currentEta > 2) currentEta -= 1;
      setInstallerCoords({ lat: currentLat, lng: currentLng });
      setEta(currentEta);
    }, 4500);
    setTrackingIntervalId(interval);
  };

  const handleConfirmCancel = () => {
    if (trackingIntervalId) clearInterval(trackingIntervalId);
    setStep(1);
    setShowCancelModal(false);
    setShowSuccessModal(false);
    setBookingId(null);
    window.dispatchEvent(new CustomEvent('addNotification', {
      detail: {
        title: '🚫 Installation Canceled',
        message: `Dispatch aborted. Your escrowed payment of ₹${finalTotal} has been immediately refunded to your account.`
      }
    }));
  };

  const handleInstallationDone = () => {
    if (trackingIntervalId) clearInterval(trackingIntervalId);
    setStep(1);
    setBookingId(null);
    window.dispatchEvent(new CustomEvent('addNotification', {
      detail: {
        title: '🌟 Installation Verified!',
        message: 'Equipment mounted and commissioned successfully. Warranty certificate logged to your vault.'
      }
    }));
  };

  useEffect(() => {
    return () => {
      if (trackingIntervalId) clearInterval(trackingIntervalId);
    };
  }, [trackingIntervalId]);

  return (
    <SidebarLayout>
      <div className="max-w-6xl mx-auto py-6 px-4 flex flex-col gap-8">
        
        {/* ── HEADER BANNERS & TITLE ── */}
        <div className="border border-border/60 bg-gradient-to-r from-purple-950/20 via-card to-card p-6 md:p-8 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-sm relative overflow-hidden">
          <div className="flex flex-col gap-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="bg-purple-600/15 text-purple-600 border border-purple-600/30 text-[10px] font-black px-2.5 py-1 rounded-full tracking-widest uppercase">
                New Equipment Setup & Mounting
              </span>
              <span className="text-muted-foreground text-xs font-semibold">• Rajpura Jurisdiction</span>
            </div>
            <h1 className="font-luxury text-2xl md:text-4xl font-black tracking-wide text-foreground">
              APPLIANCE & DEVICE INSTALLATION DISPATCH
            </h1>
            <p className="text-xs md:text-sm text-muted-foreground font-semibold">
              Certified installation engineering, laser alignment, and warranty-backed wiring assembly for your home equipment.
            </p>
          </div>

          <Link
            to="/client/installations"
            className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground transition border border-border/60 px-4 py-2 rounded-xl bg-card/80 shadow-sm self-start md:self-center shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Modify Installation Cart</span>
          </Link>
        </div>

        {/* ── STEP INDICATORS ── */}
        <div className="flex border border-border/60 bg-card rounded-xl p-2 md:p-3 items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground shadow-sm">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg ${step === 1 ? 'bg-primary text-primary-foreground font-black shadow' : ''}`}>
            <span className="w-5 h-5 rounded-full bg-background/20 flex items-center justify-center text-[10px]">1</span>
            <span>Equipment Specs</span>
          </div>
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg ${step === 2 ? 'bg-primary text-primary-foreground font-black shadow' : ''}`}>
            <span className="w-5 h-5 rounded-full bg-background/20 flex items-center justify-center text-[10px]">2</span>
            <span>Select Installer</span>
          </div>
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg ${step === 3 ? 'bg-primary text-primary-foreground font-black shadow' : ''}`}>
            <span className="w-5 h-5 rounded-full bg-background/20 flex items-center justify-center text-[10px]">3</span>
            <span>Live Map Dispatch</span>
          </div>
        </div>

        {/* ── MAIN CONTENT GRID ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Form & Dispatch Flows */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            
            {/* ── STEP 1: INSTALLATION SPECIFICATIONS ── */}
            {step === 1 && (
              <div className="bg-card border border-border/60 p-6 rounded-2xl shadow-sm flex flex-col gap-6">
                <h3 className="font-luxury text-sm font-black tracking-widest uppercase border-b border-border/40 pb-3 flex items-center gap-2">
                  <Package className="w-4 h-4 text-primary" /> Selected Installation Manifest
                </h3>

                {/* Items in cart summary */}
                <div className="bg-muted/30 border border-border/60 p-4 rounded-xl flex flex-col gap-2">
                  <div className="flex justify-between items-center text-xs font-bold text-muted-foreground">
                    <span>APPLIANCE / EQUIPMENT ITEM(S)</span>
                    <span>EST. INSTALL LABOR</span>
                  </div>
                  <div className="flex justify-between items-center text-sm font-black text-foreground pt-1 border-t border-border/40">
                    <span className="text-primary leading-tight">{queryItems}</span>
                    <span className="font-serif font-black text-base">₹{laborFee}</span>
                  </div>
                </div>

                {/* Readiness status */}
                <div className="flex flex-col gap-2.5">
                  <label className="text-xs font-extrabold text-foreground uppercase tracking-wider">Premises Equipment Readiness</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setReadiness('box_ready')}
                      className={`p-4 rounded-xl border-2 font-bold text-left transition flex flex-col gap-1 ${
                        readiness === 'box_ready'
                          ? 'border-purple-600 bg-purple-600/10 text-foreground shadow-md'
                          : 'border-border bg-card hover:bg-muted text-muted-foreground'
                      }`}
                    >
                      <span className="text-xs font-black flex items-center justify-between">
                        📦 Equipment Ready in Box
                        {readiness === 'box_ready' && <Check className="w-4 h-4 text-purple-600" />}
                      </span>
                      <span className="text-[11px] opacity-80 font-semibold">New device bought and available on premises. No hardware surcharge.</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReadiness('need_mounting_kit')}
                      className={`p-4 rounded-xl border-2 font-bold text-left transition flex flex-col gap-1 ${
                        readiness === 'need_mounting_kit'
                          ? 'border-purple-600 bg-purple-600/10 text-foreground shadow-md'
                          : 'border-border bg-card hover:bg-muted text-muted-foreground'
                      }`}
                    >
                      <span className="text-xs font-black flex items-center justify-between">
                        🛠️ Require Mounting Hardware
                        {readiness === 'need_mounting_kit' && <Check className="w-4 h-4 text-purple-600" />}
                      </span>
                      <span className="text-[11px] opacity-80 font-semibold">Pro brings heavy-duty masonry wall fasteners & electrical leads (+₹150).</span>
                    </button>
                  </div>
                </div>

                {/* Mounting Notes */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-extrabold text-foreground uppercase tracking-wider">Mounting & Location Specs (Optional)</label>
                  <textarea
                    value={mountingNotes}
                    onChange={(e) => setMountingNotes(e.target.value)}
                    placeholder="e.g., Concrete living room ceiling 11ft height, require concealed wire piping, ladder required..."
                    className="w-full border border-border/80 bg-card rounded-xl p-3 text-xs resize-none h-20 focus:outline-none focus:border-primary font-semibold shadow-inner"
                  />
                </div>

                {/* Schedule */}
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-extrabold text-foreground uppercase tracking-wider">Dispatch Window</label>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setScheduleType('instant')}
                      className={`flex-1 p-3.5 rounded-xl border-2 font-black text-xs tracking-wider uppercase transition shadow-sm ${
                        scheduleType === 'instant' ? 'bg-primary text-primary-foreground border-primary' : 'bg-card border-border hover:bg-muted text-muted-foreground'
                      }`}
                    >
                      ⚡ Instant Dispatch (~20 mins)
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleType('scheduled')}
                      className={`flex-1 p-3.5 rounded-xl border-2 font-black text-xs tracking-wider uppercase transition shadow-sm ${
                        scheduleType === 'scheduled' ? 'bg-primary text-primary-foreground border-primary' : 'bg-card border-border hover:bg-muted text-muted-foreground'
                      }`}
                    >
                      📅 Schedule Date & Time
                    </button>
                  </div>
                  {scheduleType === 'scheduled' && (
                    <input
                      type="datetime-local"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="border border-border bg-card rounded-xl p-3 text-xs font-extrabold focus:outline-none focus:border-primary mt-2 shadow-inner"
                    />
                  )}
                </div>

                <button
                  onClick={handleFindInstallers}
                  disabled={loading}
                  className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-black text-xs tracking-[0.15em] uppercase py-4 px-6 rounded-xl transition shadow-lg hover:shadow-xl active:scale-95 flex items-center justify-center gap-2 mt-2"
                >
                  {loading ? "Matching Specialists..." : "FIND CERTIFIED INSTALLERS"} <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* ── STEP 2: INSTALLER SELECTOR & ESCROW CHECKOUT ── */}
            {step === 2 && selectedInstaller && (
              <div className="bg-card border border-border/60 p-6 rounded-2xl shadow-sm flex flex-col gap-6">
                <h3 className="font-luxury text-sm font-black tracking-widest uppercase border-b border-border/40 pb-3 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-green-500" /> Assigned Certified Installer
                </h3>

                {/* Selected Installer Spotlight Card */}
                <div className="bg-gradient-to-br from-muted/50 to-muted/10 border-2 border-purple-600/30 p-5 rounded-2xl flex flex-col gap-4 shadow-sm">
                  <div className="flex gap-4 items-center">
                    <div className="w-14 h-14 bg-purple-700 text-white rounded-2xl flex items-center justify-center font-black text-xl shadow-md shrink-0">
                      <Wrench className="w-7 h-7" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-luxury text-base font-black text-foreground">{selectedInstaller.name}</h4>
                        <span className="bg-green-500/15 text-green-600 border border-green-500/30 text-[9px] font-black px-2 py-0.5 rounded uppercase">Verified Expert</span>
                      </div>
                      <p className="text-xs text-purple-600 dark:text-purple-400 font-extrabold mt-0.5">{selectedInstaller.specialization}</p>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground font-extrabold mt-1">
                        <span className="text-amber-500 flex items-center gap-1">★ {selectedInstaller.rating}</span>
                        <span>•</span>
                        <span>{selectedInstaller.experience_years} Yrs Exp</span>
                        <span>•</span>
                        <span>Rajpura Sector Squad</span>
                      </div>
                    </div>
                  </div>

                  {/* Certifications badges */}
                  <div className="flex flex-wrap gap-1.5 pt-3 border-t border-border/50">
                    {selectedInstaller.certifications.map((cert, i) => (
                      <span key={i} className="bg-card text-foreground text-[10px] font-extrabold px-2.5 py-1 rounded-lg border border-border/60 shadow-sm">
                        ✓ {cert}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Other available installers */}
                {installers.length > 1 && (
                  <div className="flex flex-col gap-2">
                    <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Other Available Specialists Nearby</span>
                    <div className="grid grid-cols-1 gap-2">
                      {installers.map((inst) => {
                        if (inst.id === selectedInstaller.id) return null;
                        return (
                          <div 
                            key={inst.id}
                            onClick={() => setSelectedInstaller(inst)}
                            className="p-3 bg-card border border-border/60 rounded-xl hover:border-primary cursor-pointer transition flex items-center justify-between shadow-sm"
                          >
                            <div className="flex flex-col">
                              <span className="text-xs font-black text-foreground">{inst.name}</span>
                              <span className="text-[11px] font-semibold text-muted-foreground">{inst.specialization} • ★ {inst.rating}</span>
                            </div>
                            <span className="text-primary text-[11px] font-extrabold uppercase bg-primary/10 px-2.5 py-1 rounded-lg">Select Pro</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Order Checkout breakdown */}
                <div className="border border-border/60 bg-muted/20 p-5 rounded-2xl flex flex-col gap-3">
                  <h4 className="font-luxury text-xs font-black tracking-wider uppercase text-foreground">Escrow Installation Checkout</h4>
                  <div className="flex justify-between text-xs font-bold text-muted-foreground">
                    <span>Installation Labor ({queryItems})</span>
                    <span>₹{laborFee}</span>
                  </div>
                  {hardwareFee > 0 && (
                    <div className="flex justify-between text-xs font-bold text-muted-foreground">
                      <span>Standard Mounting & Fastener Hardware Kit</span>
                      <span>₹{hardwareFee}</span>
                    </div>
                  )}
                  {discount > 0 && (
                    <div className="flex justify-between text-xs font-bold text-green-600">
                      <span>Promo Discount Applied</span>
                      <span>-₹{discount}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center text-base font-black font-luxury text-foreground pt-2 border-t border-border/60">
                    <span>Grand Escrow Total</span>
                    <span className="text-xl text-primary font-serif">₹{finalTotal}</span>
                  </div>
                </div>

                {/* Promo Input */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="PROMO CODE (Try SAVE10 or INSTALL10)"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    className="border border-border/80 rounded-xl p-3 text-xs font-bold uppercase tracking-wider bg-card focus:outline-none flex-1 focus:border-primary shadow-inner"
                  />
                  <button
                    onClick={handleApplyCoupon}
                    className="bg-secondary text-secondary-foreground hover:bg-secondary/80 font-black text-xs tracking-wider uppercase px-5 py-3 rounded-xl transition shadow"
                  >
                    Apply
                  </button>
                </div>

                <div className="flex flex-col gap-3">
                  <button
                    onClick={() => setShowPaymentModal(true)}
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-black text-xs tracking-[0.2em] uppercase py-4 px-6 rounded-xl transition shadow-lg hover:shadow-xl active:scale-95 flex justify-center items-center gap-2"
                  >
                    <span>AUTHORIZE INSTALLATION ESCROW (₹{finalTotal})</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  
                  <button
                    onClick={() => setStep(1)}
                    className="text-[11px] font-extrabold text-muted-foreground hover:text-foreground transition uppercase tracking-wider text-left"
                  >
                    ← Back to installation specs
                  </button>
                </div>

              </div>
            )}

            {/* ── STEP 3: LIVE INSTALLER TRACKING & MAP ── */}
            {step === 3 && bookingId && (
              <div className="bg-card border border-border/60 p-6 rounded-2xl shadow-sm flex flex-col gap-6">
                <div className="border-b border-border/40 pb-4 flex flex-wrap gap-4 justify-between items-center">
                  <div>
                    <span className="text-[10px] uppercase font-black text-purple-600 tracking-widest">Active Installation Squad</span>
                    <h3 className="font-luxury text-lg font-black tracking-wider text-foreground mt-0.5">TRACKING INSTALLATION PRO</h3>
                  </div>

                  {eta !== null && (
                    <div className="bg-purple-600/15 border border-purple-600/30 px-4 py-2 text-center rounded-xl shrink-0 shadow-sm">
                      <p className="text-[9px] uppercase font-extrabold text-purple-600 tracking-wider">Estimated ETA</p>
                      <p className="text-xl font-serif font-black text-purple-600">{eta} Mins</p>
                    </div>
                  )}
                </div>

                {/* Live GPS Map */}
                <div className="relative h-64 md:h-72 border border-border/60 rounded-2xl overflow-hidden shadow-inner z-0">
                  <MapContainer center={[30.4851, 76.5936]} zoom={13} style={{ height: '100%', width: '100%', zIndex: 0 }} zoomControl={false} scrollWheelZoom={false} doubleClickZoom={false} touchZoom={false}>
                    <TileLayer
                      url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
                      attribution='&copy; OpenStreetMap &copy; CARTO'
                    />
                    <Marker position={[30.4851, 76.5936]} icon={propertyIcon} />
                    {installerCoords && (
                      <Marker position={[installerCoords.lat, installerCoords.lng]} icon={installerIcon} />
                    )}
                  </MapContainer>
                  <span className="absolute bottom-3 left-3 text-[10px] uppercase font-extrabold tracking-wider text-white bg-black/75 px-3 py-1 rounded-lg border border-white/20 shadow z-[1000] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" /> Live GPS Vector Active
                  </span>
                </div>

                {/* Status Pipeline */}
                <div className="flex flex-col gap-4">
                  <div className="p-4 bg-muted/40 border border-border/60 rounded-2xl text-xs font-semibold leading-relaxed text-muted-foreground flex flex-col gap-2.5 shadow-inner">
                    <p className="text-foreground uppercase font-extrabold text-xs tracking-wider mb-0.5 flex items-center gap-1.5">
                      <ShieldCheck className="w-4.5 h-4.5 text-green-500" /> Installation Dispatch Pipeline
                    </p>
                    <p className="flex items-center gap-2">✓ <strong className="text-foreground">Booking ID:</strong> #{bookingId} (Escrow Secured: ₹{finalTotal})</p>
                    <p className="flex items-center gap-2">✓ <strong className="text-foreground">Assigned Pro:</strong> {selectedInstaller?.name} (Brand & Police Verified)</p>
                    <p className="flex items-center gap-2">✓ <strong className="text-foreground">Tooling Manifest:</strong> Carrying precision mounting drill, wall fasteners, laser alignment tool, & multimeter.</p>
                    <p className="flex items-center gap-2">✓ <strong className="text-foreground">Route State:</strong> Installer en route to your Rajpura coordinates via live GPS routing.</p>
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowCancelModal(true)}
                      className="flex-1 border-2 border-border/80 hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-500 font-black text-xs tracking-wider uppercase py-4 px-6 rounded-xl transition shadow-sm active:scale-95"
                    >
                      Cancel Installation
                    </button>
                    <button
                      onClick={handleInstallationDone}
                      className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90 font-black text-xs tracking-wider uppercase py-4 px-6 rounded-xl shadow-md transition active:scale-95"
                    >
                      Verify Installation Done ✓
                    </button>
                  </div>
                </div>

              </div>
            )}

          </div>

          {/* Right Column: Installation Standards & Guarantee */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="bg-card border border-border/60 p-6 rounded-2xl shadow-sm flex flex-col gap-5">
              <span className="text-[10px] font-black tracking-[0.25em] uppercase text-purple-600 border-b border-border/40 pb-2.5">
                WHY FIXIT INSTALLATIONS?
              </span>
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-purple-600/15 text-purple-600 flex items-center justify-center font-black text-lg shrink-0">
                  ⚡
                </div>
                <div>
                  <h5 className="font-bold text-sm text-foreground">Brand Warranty Preserved</h5>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed font-semibold">
                    Our installers are authorized across Havells, Anchor, LG, Philips, and Bosch. Your appliance warranty remains 100% intact after mounting.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-purple-600/15 text-purple-600 flex items-center justify-center font-black text-lg shrink-0">
                  🎯
                </div>
                <div>
                  <h5 className="font-bold text-sm text-foreground">Laser Precision Alignment</h5>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed font-semibold">
                    We use digital laser levelers to ensure fans, brackets, televisions, and geysers are installed with 0-degree tilt and secure wall anchorage.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-purple-600/15 text-purple-600 flex items-center justify-center font-black text-lg shrink-0">
                  🛡️
                </div>
                <div>
                  <h5 className="font-bold text-sm text-foreground">30-Day Installation Guarantee</h5>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed font-semibold">
                    If any mounting loiters, wiring loosens, or vibrations occur within 30 days, a Rajpura squad technician re-inspects at ₹0 cost.
                  </p>
                </div>
              </div>
            </div>

            {/* Support Helpcard */}
            <div className="bg-gradient-to-br from-card to-muted/50 border border-border/60 p-6 rounded-2xl shadow-sm text-center flex flex-col items-center gap-2">
              <h5 className="font-luxury font-black text-sm text-foreground">Need Urgent Installation Help?</h5>
              <p className="text-xs text-muted-foreground font-semibold max-w-sm">
                Our Rajpura dispatch desk is active 24/7 for commercial setups, bulk light installations, and automation wiring.
              </p>
              <button 
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('addNotification', {
                    detail: { title: '📞 Connecting Dispatch...', message: 'Connecting to Rajpura Installation Desk Coordinator...' }
                  }));
                }}
                className="mt-2 bg-foreground text-background font-black text-xs tracking-wider uppercase px-5 py-2.5 rounded-xl hover:bg-foreground/90 transition shadow-sm"
              >
                📞 Contact Dispatch Desk
              </button>
            </div>
          </div>

        </div>

      </div>

      {/* ── ESCROW AUTHORIZATION MODAL ── */}
      <AnimatePresence>
        {showPaymentModal && (
          <div className="fixed inset-0 bg-background/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-card border-2 border-primary/40 p-6 md:p-8 rounded-2xl shadow-2xl max-w-md w-full flex flex-col gap-5"
            >
              <div className="flex justify-between items-center border-b border-border/50 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-6 h-6 text-green-500" />
                  <h3 className="font-luxury font-black text-lg text-foreground">AUTHORIZE ESCROW</h3>
                </div>
                <span className="text-[10px] font-black uppercase text-green-500 bg-green-500/10 px-2 py-1 rounded-lg border border-green-500/20">Secure Vault</span>
              </div>

              <div className="bg-muted/40 p-4 rounded-xl flex flex-col gap-2 border border-border/60 text-xs font-semibold">
                <div className="flex justify-between">
                  <span>Selected Specialist:</span>
                  <span className="font-bold text-foreground">{selectedInstaller?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span>Service Manifest:</span>
                  <span className="font-bold text-primary">{queryItems}</span>
                </div>
                <div className="flex justify-between border-t border-border/40 pt-2 text-sm font-black">
                  <span>Total Escrow Lock:</span>
                  <span className="text-primary font-serif">₹{finalTotal}</span>
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed font-semibold">
                Your ₹{finalTotal} payment is safely held in FixIt Escrow and will only be released to the installer after you verify that mounting and operation are 100% complete.
              </p>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="flex-1 border-2 border-border hover:bg-muted font-bold text-xs uppercase py-3.5 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAuthorizePayment}
                  disabled={paymentLoading}
                  className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90 font-black text-xs uppercase py-3.5 rounded-xl shadow-lg transition duration-300 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {paymentLoading ? "Securing Vault..." : "CONFIRM & DISPATCH"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── INSTALLER DISPATCHED CELEBRATION MODAL ── */}
      <AnimatePresence>
        {showSuccessModal && (
          <div className="fixed inset-0 bg-background/85 backdrop-blur-md z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.85, opacity: 0, y: 30 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: "spring", stiffness: 350, damping: 25 }}
              className="bg-card border-2 border-purple-600/50 shadow-2xl rounded-2xl p-6 md:p-8 max-w-md w-full text-center flex flex-col items-center gap-5 relative overflow-hidden"
            >
              <div className="w-20 h-20 bg-purple-600/10 border-2 border-purple-600/30 rounded-full flex items-center justify-center text-purple-600 shadow-inner mt-1">
                <CheckCircle className="w-10 h-10 animate-bounce text-purple-600" />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-black tracking-[0.25em] text-purple-600">Escrow Locked & Installer Dispatched</span>
                <h2 className="text-2xl md:text-3xl font-black font-luxury text-foreground tracking-wide">INSTALLER DISPATCHED!</h2>
                <p className="text-xs text-muted-foreground font-semibold leading-relaxed mt-1">
                  Your certified installation engineer has been assigned and is en route to your <strong className="text-foreground">Rajpura, Punjab</strong> coordinates.
                </p>
              </div>

              <div className="w-full bg-muted/40 border border-border rounded-xl p-4 flex flex-col gap-3.5 text-left my-1 shadow-sm">
                <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Assigned Engineer</span>
                  <span className="bg-purple-600/15 text-purple-600 font-bold text-[9px] px-2 py-0.5 rounded uppercase border border-purple-600/25">Laser Armed</span>
                </div>
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-full bg-purple-700 text-white flex items-center justify-center font-black text-lg shadow-md shrink-0">
                    <Wrench className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-luxury font-bold text-sm text-foreground truncate">{selectedInstaller?.name}</h4>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 font-semibold">
                      <span className="text-amber-500 font-black">★ {selectedInstaller?.rating}</span>
                      <span>•</span>
                      <span>{selectedInstaller?.experience_years} Yrs Exp</span>
                      <span>•</span>
                      <span className="text-green-600 font-extrabold">Brand Pro ✓</span>
                    </div>
                  </div>
                </div>
                <div className="pt-2.5 border-t border-border/50 flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-foreground">
                    <Clock className="w-3.5 h-3.5 text-purple-600" /> ETA: {eta} Minutes
                  </span>
                  <span 
                    className="text-purple-600 dark:text-purple-400 hover:underline cursor-pointer flex items-center gap-1 font-extrabold"
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent('addNotification', {
                        detail: { title: '📞 Connecting Pro...', message: `Calling installation engineer ${selectedInstaller?.name} via encrypted proxy...` }
                      }));
                    }}
                  >
                    📞 Call Pro
                  </span>
                </div>
              </div>

              <button
                onClick={() => setShowSuccessModal(false)}
                className="w-full bg-purple-600 text-white hover:bg-purple-700 font-black text-xs tracking-wider uppercase py-4 rounded-xl shadow-lg hover:shadow-xl transition-all active:scale-95 flex items-center justify-center gap-2 mt-1"
              >
                <span>VIEW LIVE TRACKING & MAP</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── CANCELLATION WARNING & CONFIRMATION MODAL ── */}
      <AnimatePresence>
        {showCancelModal && (
          <div className="fixed inset-0 bg-background/85 backdrop-blur-md z-[110] flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.85, opacity: 0, y: 30 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: "spring", stiffness: 350, damping: 25 }}
              className="bg-card border-2 border-red-500/50 shadow-2xl rounded-2xl p-6 md:p-8 max-w-md w-full text-center flex flex-col items-center gap-5 relative overflow-hidden"
            >
              <div className="w-20 h-20 bg-red-500/10 border-2 border-red-500/30 rounded-full flex items-center justify-center text-red-500 shadow-inner mt-1">
                <AlertTriangle className="w-10 h-10 animate-pulse text-red-500" />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-red-500">Action Required • Active Dispatch</span>
                <h2 className="text-2xl font-black font-luxury text-foreground tracking-wide">CANCEL INSTALLATION?</h2>
                <p className="text-xs text-muted-foreground font-semibold leading-relaxed mt-1">
                  Your certified installer <strong className="text-foreground">{selectedInstaller?.name}</strong> is currently en route to your <strong className="text-foreground">Rajpura</strong> property with mounting hardware (ETA {eta} mins).
                </p>
              </div>

              <div className="w-full bg-muted/40 border border-red-500/20 rounded-xl p-4 text-left my-0.5 text-xs font-semibold text-muted-foreground flex flex-col gap-2 shadow-sm">
                <p className="text-foreground uppercase font-bold text-[11px] tracking-wider flex items-center gap-1.5 text-amber-500">
                  ⚠️ Escrow & Cancellation Terms
                </p>
                <p>• <strong className="text-foreground">Full Instant Refund:</strong> Your escrowed installation payment of <span className="text-green-500 font-bold">₹{finalTotal}</span> will be released immediately back to your payment account.</p>
                <p>• <strong className="text-foreground">Squad Recall:</strong> The technician&apos;s active installation dispatch assignment will be terminated.</p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 w-full mt-2">
                <button
                  onClick={() => setShowCancelModal(false)}
                  className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90 font-black text-xs tracking-wider uppercase py-4 px-5 rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-1.5"
                >
                  <span>KEEP INSTALLATION</span>
                </button>
                <button
                  onClick={handleConfirmCancel}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white font-black text-xs tracking-wider uppercase py-4 px-5 rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-1.5"
                >
                  <span>CONFIRM CANCEL</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </SidebarLayout>
  )
}
