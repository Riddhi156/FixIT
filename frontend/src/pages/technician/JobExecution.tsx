import React, { useState } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Wrench,
  MapPin,
  Phone,
  MessageSquare,
  Navigation,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  ArrowRight,
  ChevronLeft,
  Send,
  Check,
  ExternalLink,
  DollarSign
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import SidebarLayout from '@/components/common/SidebarLayout'

interface Message {
  id: number
  sender: 'pro' | 'client'
  text: string
  time: string
}

export default function JobExecution() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || 'en'
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const jobId = searchParams.get('id') || '8492'
  const rawJobType = searchParams.get('type') || 'Tap & Plumbing Repair'
  const rawJobDesc = searchParams.get('desc') || 'Kitchen tap leaking from base - requires seal inspection and valve adjustment'
  const rawJobAddress = searchParams.get('address') || 'Model Town, Rajpura, Punjab'
  const jobPrice = searchParams.get('price') || '₹350-450'
  const jobStatus = searchParams.get('status') || 'Urgent'

  const isPlumbing = rawJobType.toLowerCase().includes('tap') || rawJobType.toLowerCase().includes('pipe') || rawJobType.toLowerCase().includes('ro') || rawJobType.toLowerCase().includes('water');
  const isGeyser = rawJobType.toLowerCase().includes('geyser') || rawJobType.toLowerCase().includes('heat');
  
  const defaultDiagnosticSummary = isPlumbing
    ? "Root Cause Probability: Degradation of internal nitrile O-ring seals or calcium scaling across mixer valve cartridge. Water pressure in Rajpura sectors typically ranges 45–60 PSI, requiring heavy-duty teflon thread seating."
    : isGeyser
    ? "Root Cause Probability: Thermostat overload cutout trip or heavy hard-water calcification across copper heating sheath. Requires insulation resistance testing before reconnecting mains."
    : "Root Cause Probability: Wear and tear of standard electromechanical assembly joints or wiring termination fatigue. Inspect for voltage drop and mechanical play before operating.";

  const defaultToolManifest = isPlumbing
    ? [
        { key: 'tool1', name: '10-inch Adjustable Monkey Wrench & Slip-Joint Pliers' },
        { key: 'tool2', name: 'High-Density Teflon Plumber Threading Tape' },
        { key: 'tool3', name: 'Assorted Nitrile & Brass O-Ring Replacement Kit (15mm/20mm)' },
        { key: 'safety', name: 'Waterproof Flooring Mat & Gloves' }
      ]
    : isGeyser
    ? [
        { key: 'tool1', name: 'Digital Multimeter (Continuity & Voltage checking)' },
        { key: 'tool2', name: 'Replacement 3KW Heating Sheath & Thermostat Cutouts' },
        { key: 'tool3', name: 'Heavy-duty Wall Anchor Fasteners & Drill' },
        { key: 'safety', name: '1000V Insulated Electrician Safety Gloves' }
      ]
    : [
        { key: 'tool1', name: 'Comprehensive Precision Diagnostic Toolset' },
        { key: 'tool2', name: 'OEM Replacement Fasteners & Wiring Lead' },
        { key: 'tool3', name: 'Laser Alignment & Digital Testing Equipment' },
        { key: 'safety', name: 'Standard Safety Gear & Cleanroom Booties' }
      ];

  // Dynamically translate descriptions and specifications when user switches language
  const getLocalizedJobDetails = () => {
    if (lang.startsWith('hi')) {
      return {
        type: isPlumbing ? "नल एवं प्लंबिंग मरम्मत" : isGeyser ? "गीज़र मरम्मत" : rawJobType,
        desc: isPlumbing ? "किचन का नल आधार से रिस रहा है - सील जांच और वाल्व सुधार आवश्यक है" : rawJobDesc,
        address: rawJobAddress.includes("Rajpura") ? "मॉडल टाउन, राजपुरा, पंजाब" : rawJobAddress,
        clientMsg: `नमस्ते, मैंने निवेदन प्रस्तुत किया है: "${isPlumbing ? "किचन का नल आधार से रिस रहा है" : rawJobDesc}"। कृपया आवश्यक प्लंबिंग सील साथ लाएं।`,
        proMsg: "कार्य स्वीकार लिया गया! मैंने तकनीकी विनिर्देश देख लिए हैं और आवश्यक पार्ट्स साथ ला रहा हूँ।",
        diagnostic: isPlumbing 
          ? "मूल कारण संभावना: आंतरिक नाइट्राइल ओ-रिंग सील का क्षरण या मिक्सर वाल्व कार्ट्रिज में कैल्शियम जमाव। राजपुरा सेक्टर्स में पानी का दबाव आमतौर पर 45-60 PSI रहता है, जिसके लिए हेवी-ड्यूटी टेफ्लॉन थ्रेड आवश्यक है।"
          : defaultDiagnosticSummary,
        tools: isPlumbing ? [
          { key: 'tool1', name: '10-इंच एडजस्टेबल मंकी रिंच और स्लिप-जॉइंट प्लायर' },
          { key: 'tool2', name: 'हाई-डेंसिटी टेफ्लॉन प्लंबर थ्रेडिंग टेप' },
          { key: 'tool3', name: 'नाभिकीय एवं पीतल ओ-रिंग रिप्लेसमेंट किट (15mm/20mm)' },
          { key: 'safety', name: 'वॉटरप्रूफ फ्लोरिंग मैट और सुरक्षा दस्ताने' }
        ] : defaultToolManifest
      };
    } else if (lang.startsWith('mr')) {
      return {
        type: isPlumbing ? "नळ आणि प्लंबिंग दुरुस्ती" : isGeyser ? "गीझर दुरुस्ती" : rawJobType,
        desc: isPlumbing ? "स्वयंपाकघरातील नळ खालून गळत आहे - सील तपासणे आणि व्हॉल्व्ह दुरुस्त करणे आवश्यक आहे" : rawJobDesc,
        address: rawJobAddress.includes("Rajpura") ? "मॉडेल टाऊन, राजपुरा, पंजाब" : rawJobAddress,
        clientMsg: `नमस्कार, मी विनंती नोंदवली आहे: "${isPlumbing ? "स्वयंपाकघरातील नळ खालून गळत आहे" : rawJobDesc}". कृपया आवश्यक प्लंबिंग सील सोबत आणा.`,
        proMsg: "काम स्वीकारले गेले आहे! मी तांत्रिक तपशील तपासले आहेत आणि आवश्यक पार्ट सोबत घेत आहे.",
        diagnostic: isPlumbing 
          ? "संभाव्य कारण: अंतर्गत नायट्राइल ओ-रिंग सील झिजणे किंवा मिक्सर व्हॉल्व्हवर कॅल्शियम साचणे. राजपुरा भागात पाण्याचा दाब साधारणपणे 45-60 PSI असतो, ज्यामुळे मजबूत टेफ्लॉन टेप आवश्यक आहे."
          : defaultDiagnosticSummary,
        tools: isPlumbing ? [
          { key: 'tool1', name: '10-इंच अॅडजेस्टेबल मंकी रिंच आणि स्लिप-जॉइंट प्लायर' },
          { key: 'tool2', name: 'हाय-डेन्सिटी टेफ्लॉन प्लंबर थ्रेडिंग टेप' },
          { key: 'tool3', name: 'नायट्राइल आणि ब्रास ओ-रिंग रिप्लेसमेंट किट (15mm/20mm)' },
          { key: 'safety', name: 'वॉटरप्रूफ फ्लोरिंग मॅट आणि सुरक्षा मोजे' }
        ] : defaultToolManifest
      };
    } else if (lang.startsWith('ta')) {
      return {
        type: isPlumbing ? "குழாய் மற்றும் பிளம்பிங் பழுதுபார்ப்பு" : isGeyser ? "கீசர் பழுதுபார்ப்பு" : rawJobType,
        desc: isPlumbing ? "சமையலறை குழாயின் அடியில் நீர் கசிகிறது - சீல் சோதனை மற்றும் வால்வு சரிசெய்தல் தேவை" : rawJobDesc,
        address: rawJobAddress.includes("Rajpura") ? "மாடல் டவுன், ராஜ்புரா, பஞ்சாப்" : rawJobAddress,
        clientMsg: `வணக்கம், நான் பதிவு செய்துள்ள கோரிக்கை: "${isPlumbing ? "சமையலறை குழாயின் அடியில் நீர் கசிகிறது" : rawJobDesc}". தயவுசெய்து தேவையான பிளம்பிங் சீல்களை கொண்டு வரவும்.`,
        proMsg: "பணி ஏற்றுக்கொள்ளப்பட்டது! நான் விவரங்களை ஆய்வு செய்துள்ளேன், தேவையான உதிரிபாகங்களை கொண்டு வருகிறேன்.",
        diagnostic: isPlumbing 
          ? "மூல காரணி வாய்ப்பு: உள் நைட்ரைல் ஓ-ரிங் சீல்களின் தேய்மானம் அல்லது மிக்சர் வால்வில் கால்சியம் படிவு. ராஜ்புரா பகுதிகளில் நீரின் அழுத்தம் 45–60 PSI ஆக இருக்கும் என்பதால் வலுவான டெஃப்ளான் டேப் தேவை."
          : defaultDiagnosticSummary,
        tools: isPlumbing ? [
          { key: 'tool1', name: '10-அங்குல அனுசரிப்பு மங்கி ரிஞ்ச் & ஸ்லிப் பிளேயர்ஸ்' },
          { key: 'tool2', name: 'அடர்வான டெஃப்ளான் பிளம்பர் த்ரெட்டிங் டேப்' },
          { key: 'tool3', name: 'ஓ-ரிங் மாற்றீட்டு கிட் (15mm/20mm)' },
          { key: 'safety', name: 'நீர் புகா விரிப்பு மற்றும் பாதுகாப்பு கையுறைகள்' }
        ] : defaultToolManifest
      };
    } else if (lang.startsWith('te')) {
      return {
        type: isPlumbing ? "కుళాయి మరియు ప్లంబింగ్ మరమ్మత్తు" : isGeyser ? "గీజర్ మరమ్మత్తు" : rawJobType,
        desc: isPlumbing ? "వంటగది కుళాయి అడుగు భాగం నుండి నీరు కారుతోంది - సీల్ తనిఖీ మరియు వాల్వ్ సవరణ అవసరం" : rawJobDesc,
        address: rawJobAddress.includes("Rajpura") ? "మాడల్ టౌన్, రాజ్‌పురా, పంజాబ్" : rawJobAddress,
        clientMsg: `నమస్తే, నేను పంపిన అభ్యర్థన: "${isPlumbing ? "వంటగది కుళాయి అడుగు భాగం నుండి నీరు కారుతోంది" : rawJobDesc}". దయచేసి అవసరమైన ప్లంబింగ్ సీల్స్ తీసుకురాగలరు.`,
        proMsg: "పని స్వీకరించబడింది! నేను సాంకేతిక వివరాలను పరిశీలించాను మరియు అవసరమైన విడిభాగాలతో బయలుదేరుతున్నాను.",
        diagnostic: isPlumbing 
          ? "రూట్ కారణం అవకాశం: అంతర్గత ఓ-రింగ్ సీల్స్ దెబ్బతినడం లేదా మిక్సర్ వాల్వ్ కార్ట్రిడ్జ్‌లో క్యాల్షియం పేరుకుపోవడం. రాజ్‌పురా ప్రాంతంలో నీటి పీడనం సాధారణంగా 45–60 PSI ఉంటుంది, అందువల్ల హెవీ-డ్యూటీ టెఫ్లాన్ టేప్ అవసరం."
          : defaultDiagnosticSummary,
        tools: isPlumbing ? [
          { key: 'tool1', name: '10-అంగుళాల అడ్జస్టబుల్ మంకీ రింఛ్ & స్లిప్-జాయింట్ ప్లేయర్స్' },
          { key: 'tool2', name: 'హై-డెన్సిటీ టెఫ్లాన్ ప్లంబర్ థ్రెడ్డింగ్ టేప్' },
          { key: 'tool3', name: 'నైట్రైల్ & బ్రాస్ ఓ-రింగ్ రీప్లేస్‌మెంట్ కిట్ (15mm/20mm)' },
          { key: 'safety', name: 'వాటర్‌ప్రూఫ్ ఫ్లోరింగ్ మ్యాట్ & భద్రతా గ్లౌజులు' }
        ] : defaultToolManifest
      };
    }
    return {
      type: rawJobType,
      desc: rawJobDesc,
      address: rawJobAddress,
      clientMsg: `Hello, I submitted request for: "${rawJobDesc}". Please bring necessary plumbing seals.`,
      proMsg: "Job accepted! I have reviewed your technical specs and am loading the required replacement parts now.",
      diagnostic: defaultDiagnosticSummary,
      tools: defaultToolManifest
    };
  };
  
  const loc = getLocalizedJobDetails();

  const [checklist, setChecklist] = useState({
    tool1: true,
    tool2: false,
    tool3: false,
    safety: true
  })

  const [customMsg, setCustomMsg] = useState('')
  const [messages, setMessages] = useState<Message[]>([
    { id: 1, sender: 'client', text: loc.clientMsg, time: '12:04 PM' },
    { id: 2, sender: 'pro', text: loc.proMsg, time: '12:05 PM' }
  ])

  // Update messages text if language changes and messages haven't been modified heavily
  React.useEffect(() => {
    setMessages([
      { id: 1, sender: 'client', text: loc.clientMsg, time: '12:04 PM' },
      { id: 2, sender: 'pro', text: loc.proMsg, time: '12:05 PM' }
    ]);
  }, [lang]);

  const [showCompleteModal, setShowCompleteModal] = useState(false)
  const [showCallModal, setShowCallModal] = useState(false)

  const handleSendQuickMsg = (text: string) => {
    const newMsg: Message = {
      id: Date.now(),
      sender: 'pro',
      text: text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setMessages(prev => [...prev, newMsg]);
    window.dispatchEvent(new CustomEvent('addNotification', {
      detail: { title: t('tech.job_desk.online', '💬 Broadcast Sent'), message: t('tech.job_desk.instant_sms_chat', 'Instant update delivered to client phone.') }
    }));
  };

  const handleSendCustomMsg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customMsg.trim()) return;
    handleSendQuickMsg(customMsg.trim());
    setCustomMsg('');
  };

  const handleCompleteJob = () => {
    setShowCompleteModal(false);
    window.dispatchEvent(new CustomEvent('addNotification', {
      detail: {
        title: '🎉 ' + t('tech.job_desk.mark_complete_btn', 'Job Completed!'),
        message: `${t('tech.job_desk.payout_release', 'Escrow unlocked:')} ${jobPrice}`
      }
    }));
    navigate('/technician/dashboard');
  };

  const toggleChecklist = (key: string) => {
    setChecklist(prev => ({ ...prev, [key as keyof typeof prev]: !prev[key as keyof typeof prev] }));
  };

  return (
    <SidebarLayout>
      <div className="max-w-6xl mx-auto py-6 px-4 flex flex-col gap-8">
        
        {/* ── HEADER BANNERS ── */}
        <div className="border border-border/60 bg-gradient-to-r from-card via-card to-muted/40 p-6 md:p-8 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-sm">
          <div className="flex flex-col gap-1.5 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="bg-green-500/15 text-green-600 border border-green-500/30 text-[10px] font-black px-2.5 py-1 rounded-full tracking-widest uppercase animate-pulse">
                {t('tech.job_desk.active_dispatch', '🟢 ACTIVE DISPATCH IN PROGRESS')}
              </span>
              <span className="text-muted-foreground text-xs font-bold">• {t('tech.job_desk.job_num', 'Job #')}{jobId}</span>
              <span className="text-muted-foreground text-xs font-bold">• {t('tech.job_desk.rajpura_jurisdiction', 'Rajpura Jurisdiction')}</span>
            </div>
            <h1 className="font-luxury text-2xl md:text-3xl font-black tracking-wide text-foreground mt-1">
              {t('tech.job_desk.title', 'JOB OPERATIONS & CLIENT COMMUNICATOR')}
            </h1>
            <p className="text-xs md:text-sm text-muted-foreground font-semibold">
              {t('tech.job_desk.subtitle', 'Live service briefing, hardware manifest, and one-tap client dispatch communication desk.')}
            </p>
          </div>

          <Link
            to="/technician/available-jobs"
            className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground transition border border-border/60 px-4 py-2.5 rounded-xl bg-card shadow-sm shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{t('tech.job_desk.back_queue', 'Back to Job Queue')}</span>
          </Link>
        </div>

        {/* ── TWO COLUMN RESPONSIVE GRID ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LEFT COLUMN (7 cols): TECHNICAL DOSSIER & MANIFEST */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            
            {/* Main Job Specs Box */}
            <div className="bg-card border border-border/60 p-6 rounded-2xl shadow-sm flex flex-col gap-5">
              <div className="flex justify-between items-start gap-4 border-b border-border/40 pb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="bg-primary/10 text-primary border border-primary/20 font-black text-[10px] px-2.5 py-1 rounded uppercase tracking-wider">
                      {loc.type}
                    </span>
                    {jobStatus === 'Urgent' && (
                      <span className="bg-red-500/15 text-red-600 border border-red-500/30 font-black text-[10px] px-2 py-1 rounded uppercase flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> {t('tech.job_desk.urgent_priority', 'Urgent Priority')}
                      </span>
                    )}
                  </div>
                  <h2 className="font-serif text-xl md:text-2xl font-black text-foreground leading-snug">{loc.desc}</h2>
                </div>

                <div className="text-right shrink-0 bg-muted/40 border border-border/60 p-3 rounded-xl">
                  <span className="text-[9px] font-extrabold uppercase text-muted-foreground tracking-wider block">{t('tech.job_desk.escrow_guarantee', 'Escrow Guarantee')}</span>
                  <span className="font-serif font-black text-xl text-green-600 block">{jobPrice}</span>
                  <span className="text-[9px] font-bold text-green-600 flex items-center justify-end gap-1 mt-0.5">
                    <ShieldCheck className="w-3 h-3" /> {t('tech.job_desk.locked_vault', 'Locked in Vault')}
                  </span>
                </div>
              </div>

              {/* Location details */}
              <div className="flex items-center justify-between p-4 bg-muted/20 border border-border/60 rounded-xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center font-black shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold text-muted-foreground uppercase tracking-wider block">{t('tech.job_desk.client_property_location', 'Client Property Location')}</span>
                    <span className="text-sm font-bold text-foreground block mt-0.5">{loc.address}</span>
                  </div>
                </div>
                
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(rawJobAddress)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-primary text-primary-foreground text-[11px] font-black uppercase tracking-wider px-3.5 py-2 rounded-xl flex items-center gap-1 shadow hover:bg-primary/90 transition"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{t('tech.job_desk.navigate', 'Navigate')}</span>
                </a>
              </div>

              {/* AI Technical Diagnosis Dossier */}
              <div className="border border-purple-600/30 bg-purple-600/5 p-4 rounded-xl flex flex-col gap-2">
                <span className="text-[10px] font-black uppercase text-purple-600 tracking-wider flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5" /> {t('tech.job_desk.ai_dossier_title', 'AI Technical Repair Dossier')}
                </span>
                <p className="text-xs font-semibold text-foreground leading-relaxed">
                  {loc.diagnostic}
                </p>
              </div>
            </div>

            {/* Required Tooling & Hardware Manifest Checklist */}
            <div className="bg-card border border-border/60 p-6 rounded-2xl shadow-sm flex flex-col gap-4">
              <div className="flex justify-between items-center border-b border-border/40 pb-3">
                <h3 className="font-luxury font-black text-xs tracking-wider uppercase text-foreground flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-500" /> {t('tech.job_desk.tooling_manifest_title', 'Pre-Flight Tooling & Hardware Manifest')}
                </h3>
                <span className="text-[10px] font-extrabold text-muted-foreground">{t('tech.job_desk.tap_check_kit', 'Tap to check kit')}</span>
              </div>
              
              <p className="text-xs text-muted-foreground font-semibold">
                {t('tech.job_desk.ensure_parts_desc', 'Ensure you have loaded the following parts before departing for')}: <strong className="text-foreground">{loc.address}</strong>
              </p>

              <div className="flex flex-col gap-2 pt-1">
                {loc.tools.map((item) => {
                  const isChecked = checklist[item.key as keyof typeof checklist];
                  return (
                    <div
                      key={item.key}
                      onClick={() => toggleChecklist(item.key)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition flex items-center gap-3 font-semibold text-xs ${
                        isChecked ? 'bg-green-500/10 border-green-500/30 text-foreground' : 'bg-card border-border/80 text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-md border flex items-center justify-center text-white shrink-0 ${isChecked ? 'bg-green-600 border-green-600' : 'border-border'}`}>
                        {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                      <span className={isChecked ? 'line-through opacity-80' : ''}>{item.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Job Completion Action Buttons */}
            <div className="bg-card border border-border/60 p-6 rounded-2xl shadow-sm flex flex-col gap-3">
              <button
                onClick={() => setShowCompleteModal(true)}
                className="w-full bg-green-600 hover:bg-green-700 text-white font-black text-xs tracking-[0.15em] uppercase py-4 rounded-xl transition shadow-lg hover:shadow-xl active:scale-95 flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4.5 h-4.5" />
                <span>{t('tech.job_desk.mark_complete_btn', 'MARK JOB COMPLETE & COLLECT ESCROW')} ({jobPrice})</span>
              </button>

              <div className="flex justify-between items-center px-1 flex-wrap gap-2">
                <span className="text-[11px] font-bold text-muted-foreground">{t('tech.job_desk.trouble_access', 'Having trouble with client access?')}</span>
                <button
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('addNotification', {
                      detail: { title: '⚠️ Support Case Logged', message: 'Rajpura dispatch supervisory desk has been notified to assist with this job.' }
                    }));
                  }}
                  className="text-[11px] font-extrabold text-red-500 hover:underline uppercase"
                >
                  {t('tech.job_desk.report_issue', 'Report Issue / Reschedule →')}
                </button>
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN (5 cols): CLIENT COMMUNICATOR & QUICK UPDATES */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            
            {/* Client Profile Card */}
            <div className="bg-card border border-border/60 p-6 rounded-2xl shadow-sm flex flex-col gap-4">
              <span className="text-[10px] font-black uppercase tracking-widest text-primary border-b border-border/40 pb-2.5 flex items-center justify-between">
                <span>{t('tech.job_desk.assigned_client_contact', 'ASSIGNED CLIENT CONTACT')}</span>
                <span className="text-green-500 font-bold">● {t('tech.job_desk.online', 'ONLINE')}</span>
              </span>

              <div className="flex gap-3.5 items-center">
                <div className="w-12 h-12 rounded-full bg-foreground text-background flex items-center justify-center font-black text-lg shrink-0 shadow">
                  SS
                </div>
                <div>
                  <h4 className="font-luxury font-black text-base text-foreground">Sandeep Sharma</h4>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground font-extrabold mt-0.5">
                    <span className="text-amber-500">★ 4.9 {t('tech.profile.rating_score', 'Rating').split(' ')[0]}</span>
                    <span>•</span>
                    <span>{t('tech.job_desk.verified_resident', 'Verified Punjab Resident')}</span>
                  </div>
                </div>
              </div>

              {/* Instant 1-Tap Action Buttons */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={() => setShowCallModal(true)}
                  className="bg-primary text-primary-foreground font-black text-xs uppercase tracking-wider p-3.5 rounded-xl shadow hover:bg-primary/90 transition active:scale-95 flex items-center justify-center gap-2"
                >
                  <Phone className="w-4 h-4" />
                  <span>{t('tech.job_desk.call_client', 'Call Client')}</span>
                </button>

                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(rawJobAddress)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-secondary text-secondary-foreground hover:bg-secondary/80 font-black text-xs uppercase tracking-wider p-3.5 rounded-xl shadow transition active:scale-95 flex items-center justify-center gap-1.5 text-center"
                >
                  <Navigation className="w-4 h-4" />
                  <span>{t('tech.job_desk.route_map', 'Route Map')}</span>
                </a>
              </div>
              <p className="text-[10px] text-muted-foreground font-semibold text-center mt-1">
                {t('tech.job_desk.privacy_notice', '🔒 Calls route via encrypted FixIt Privacy Proxy to protect phone numbers.')}
              </p>
            </div>

            {/* Quick-Send Status Updates Hub */}
            <div className="bg-card border border-border/60 p-6 rounded-2xl shadow-sm flex flex-col gap-4">
              <span className="text-[10px] font-black uppercase tracking-wider text-foreground flex items-center justify-between border-b border-border/40 pb-2.5">
                <span className="flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-primary" /> {t('tech.job_desk.one_tap_broadcasts', 'One-Tap Quick Client Broadcasts')}
                </span>
                <span className="text-[9px] text-muted-foreground font-extrabold">{t('tech.job_desk.instant_sms_chat', 'Instant SMS & Chat')}</span>
              </span>

              <p className="text-xs text-muted-foreground font-semibold">
                {t('tech.job_desk.broadcast_prompt', 'Driving or busy repairing? Tap a button below to instantly broadcast automated updates directly to Sandeep\'s phone:')}
              </p>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  onClick={() => handleSendQuickMsg(t('tech.job_desk.broadcast_on_way_btn', '🚗 Broadcast: "I\'m on my way! (15 Mins)"'))}
                  className="p-3 bg-muted/40 hover:bg-primary hover:text-primary-foreground border border-border/60 rounded-xl text-left font-bold text-xs transition flex items-center justify-between group shadow-sm active:scale-95"
                >
                  <span>{t('tech.job_desk.broadcast_on_way_btn', '🚗 Broadcast: "I\'m on my way! (15 Mins)"')}</span>
                  <Send className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 shrink-0 ml-2" />
                </button>

                <button
                  onClick={() => handleSendQuickMsg(t('tech.job_desk.broadcast_arrived_btn', '📍 Broadcast: "Arrived at your gate!"'))}
                  className="p-3 bg-muted/40 hover:bg-primary hover:text-primary-foreground border border-border/60 rounded-xl text-left font-bold text-xs transition flex items-center justify-between group shadow-sm active:scale-95"
                >
                  <span>{t('tech.job_desk.broadcast_arrived_btn', '📍 Broadcast: "Arrived at your gate!"')}</span>
                  <Send className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 shrink-0 ml-2" />
                </button>

                <button
                  onClick={() => handleSendQuickMsg(t('tech.job_desk.broadcast_procuring_btn', '🔧 Broadcast: "Procuring spare parts (~10m)"'))}
                  className="p-3 bg-muted/40 hover:bg-primary hover:text-primary-foreground border border-border/60 rounded-xl text-left font-bold text-xs transition flex items-center justify-between group shadow-sm active:scale-95"
                >
                  <span>{t('tech.job_desk.broadcast_procuring_btn', '🔧 Broadcast: "Procuring spare parts (~10m)"')}</span>
                  <Send className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 shrink-0 ml-2" />
                </button>

                <button
                  onClick={() => handleSendQuickMsg(t('tech.job_desk.broadcast_delayed_btn', '⚠️ Broadcast: "Delayed by traffic (+10m)"'))}
                  className="p-3 bg-muted/40 hover:bg-primary hover:text-primary-foreground border border-border/60 rounded-xl text-left font-bold text-xs transition flex items-center justify-between group shadow-sm active:scale-95"
                >
                  <span>{t('tech.job_desk.broadcast_delayed_btn', '⚠️ Broadcast: "Delayed by traffic (+10m)"')}</span>
                  <Send className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 shrink-0 ml-2" />
                </button>
              </div>

              {/* Live Chat Feed with Client */}
              <div className="mt-2 border-t border-border/40 pt-4 flex flex-col gap-3">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">{t('tech.job_desk.live_chat_log', 'Live Client Chat Log')}</span>
                <div className="max-h-64 overflow-y-auto pr-1 flex flex-col gap-3">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col text-xs font-semibold p-3 rounded-xl max-w-[85%] shadow-sm ${
                        m.sender === 'pro'
                          ? 'bg-primary text-primary-foreground self-end rounded-br-none'
                          : 'bg-muted/60 text-foreground self-start border border-border/60 rounded-bl-none'
                      }`}
                    >
                      <span className="leading-relaxed">{m.text}</span>
                      <div className="flex items-center justify-between gap-2 mt-1.5 text-[9px] opacity-80 font-bold">
                        <span>{m.sender === 'pro' ? t('tech.job_desk.you_tech', 'You (Technician)') : 'Sandeep Sharma'}</span>
                        <span className="flex items-center gap-1">
                          {m.time} {m.sender === 'pro' && <span className="text-green-400">✓✓</span>}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Custom Message Input */}
                <form onSubmit={handleSendCustomMsg} className="flex gap-2 mt-1">
                  <input
                    type="text"
                    placeholder={t('tech.job_desk.type_message_placeholder', 'Type message to Sandeep...')}
                    value={customMsg}
                    onChange={(e) => setCustomMsg(e.target.value)}
                    className="border border-border/80 bg-card rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-primary flex-1 shadow-inner"
                  />
                  <button
                    type="submit"
                    className="bg-primary text-primary-foreground p-2.5 rounded-xl hover:bg-primary/90 transition shrink-0 shadow"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>

            </div>

          </div>

        </div>

      </div>

      {/* ── ENCRYPTED PROXY CALL MODAL ── */}
      <AnimatePresence>
        {showCallModal && (
          <div className="fixed inset-0 bg-background/85 backdrop-blur-md z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-card border-2 border-green-500/50 p-6 md:p-8 rounded-2xl shadow-2xl max-w-sm w-full text-center flex flex-col items-center gap-4"
            >
              <div className="w-16 h-16 bg-green-500/10 border-2 border-green-500/30 rounded-full flex items-center justify-center text-green-500 shadow-inner animate-pulse">
                <Phone className="w-8 h-8" />
              </div>
              <div>
                <span className="text-[9px] font-black uppercase text-green-500 tracking-[0.2em] bg-green-500/10 px-2.5 py-1 rounded-full border border-green-500/20">{t('tech.job_desk.encrypted_bridge_active', 'Encrypted Bridge Active')}</span>
                <h3 className="font-luxury font-black text-xl text-foreground mt-2">{t('tech.job_desk.calling', 'Calling Sandeep Sharma')}</h3>
                <p className="text-xs text-muted-foreground font-semibold mt-1">
                  {t('tech.job_desk.connecting_gateway', 'Connecting via FixIt Rajpura Privacy Gateway... (Your cell number is masked)')}
                </p>
              </div>
              <div className="w-full py-3 bg-muted/40 rounded-xl font-mono text-sm font-bold text-foreground">
                00:14 • {t('tech.job_desk.connected', 'Connected')}
              </div>
              <button
                onClick={() => setShowCallModal(false)}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-black text-xs tracking-wider uppercase py-3.5 rounded-xl shadow-md transition active:scale-95 mt-1"
              >
                {t('tech.job_desk.end_call', 'End Call')}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── JOB COMPLETION & ESCROW RELEASE CONFIRMATION MODAL ── */}
      <AnimatePresence>
        {showCompleteModal && (
          <div className="fixed inset-0 bg-background/85 backdrop-blur-md z-[110] flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.85, opacity: 0, y: 30 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-card border-2 border-primary/50 shadow-2xl rounded-2xl p-6 md:p-8 max-w-md w-full text-center flex flex-col items-center gap-5"
            >
              <div className="w-16 h-16 bg-green-500/15 border-2 border-green-500/30 rounded-full flex items-center justify-center text-green-600 shadow-inner">
                <DollarSign className="w-8 h-8" />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-green-600">{t('tech.job_desk.escrow_guarantee', 'Escrow Guarantee')}</span>
                <h2 className="text-2xl font-black font-luxury text-foreground tracking-wide">{t('tech.job_desk.release_escrow_title', 'RELEASE ESCROW PAYOUT?')}</h2>
                <p className="text-xs text-muted-foreground font-semibold leading-relaxed mt-1">
                  {t('tech.job_desk.release_escrow_desc', 'Confirm that the repair work has been satisfactorily commissioned.')}
                </p>
              </div>
              <div className="w-full bg-muted/40 border border-border p-4 rounded-xl flex flex-col gap-2 text-xs font-semibold text-left">
                <div className="flex justify-between">
                  <span>{t('tech.job_desk.job_order', 'Job Order:')}</span>
                  <span className="font-bold text-foreground">#{jobId}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t('tech.job_desk.assigned_client', 'Assigned Client:')}</span>
                  <span className="font-bold text-foreground">Sandeep Sharma</span>
                </div>
                <div className="flex justify-between border-t border-border/40 pt-2 text-sm font-black">
                  <span>{t('tech.job_desk.payout_release', 'Earnings Payout Release:')}</span>
                  <span className="text-green-600 font-serif">{jobPrice}</span>
                </div>
              </div>
              <div className="flex gap-3 w-full mt-1">
                <button
                  onClick={() => setShowCompleteModal(false)}
                  className="flex-1 border-2 border-border hover:bg-muted font-bold text-xs uppercase py-3.5 rounded-xl transition"
                >
                  {t('tech.job_desk.cancel', 'Cancel')}
                </button>
                <button
                  onClick={handleCompleteJob}
                  className="flex-1 bg-green-600 hover:bg-green-700 text-white font-black text-xs uppercase py-3.5 rounded-xl shadow-lg transition duration-300 flex items-center justify-center gap-1.5"
                >
                  <span>{t('tech.job_desk.confirm_collect', 'CONFIRM & COLLECT')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </SidebarLayout>
  )
}
