import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MapPin, AlertCircle, CheckCircle2, XCircle, ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import SidebarLayout from '@/components/common/SidebarLayout'

const BASE_JOBS_DATA = [
  {
    id: 1,
    type: 'Tap Repair',
    description: 'Kitchen tap leaking from base',
    address: 'Model Town, Rajpura, Punjab',
    price: '₹350-450',
    rating: 4.8,
    status: 'Urgent'
  },
  {
    id: 2,
    type: 'Geyser Installation',
    description: '25L electric geyser installation with mounting',
    address: 'Patel Nagar, Rajpura, Punjab',
    price: '₹1,200-1,500',
    rating: 4.5,
    status: 'Normal'
  },
  {
    id: 3,
    type: 'Geyser Not Working',
    description: 'Geyser not heating water - needs diagnosis and repair',
    address: 'Focal Point, Rajpura, Punjab',
    price: '₹600-800',
    rating: 4.9,
    status: 'Urgent'
  },
  {
    id: 4,
    type: 'RO Purifier Maintenance',
    description: 'RO not giving water - filter replacement needed',
    address: 'Caliber Plaza area, Rajpura, Punjab',
    price: '₹800-1,000',
    rating: 4.6,
    status: 'Normal'
  },
  {
    id: 5,
    type: 'Geyser Repair',
    description: 'Geyser temperature control not working',
    address: 'AeroCity, Mohali, Punjab',
    price: '₹500-700',
    rating: 4.7,
    status: 'Normal'
  },
  {
    id: 6,
    type: 'Pipe Leakage',
    description: 'Water pipe leaking in bathroom wall',
    address: 'Phase 7, Mohali, Punjab',
    price: '₹1,500-2,000',
    rating: 4.4,
    status: 'Urgent'
  }
];

export default function AvailableJobs() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const lang = i18n.language || 'en'
  const [acceptedJobs, setAcceptedJobs] = useState<number[]>([])
  const [declinedJobs, setDeclinedJobs] = useState<number[]>([])

  // Dynamically translate job titles and descriptions based on active language
  const getLocalizedJobs = () => {
    return BASE_JOBS_DATA.map(job => {
      let type = job.type;
      let desc = job.description;
      let addr = job.address;

      if (lang.startsWith('hi')) {
        if (job.id === 1) { type = 'नल की मरम्मत'; desc = 'किचन का नल आधार से रिस रहा है'; addr = 'मॉडल टाउन, राजपुरा, पंजाब'; }
        else if (job.id === 2) { type = 'गीज़र इंस्टॉलेशन'; desc = '25L इलेक्ट्रिक गीज़र इंस्टॉलेशन और माउंटिंग'; addr = 'पटेल नगर, राजपुरा, पंजाब'; }
        else if (job.id === 3) { type = 'गीज़र समस्या'; desc = 'गीज़र पानी गर्म नहीं कर रहा है - जांच और मरम्मत की जरूरत है'; addr = 'फोकल प्वाइंट, राजपुरा, पंजाब'; }
        else if (job.id === 4) { type = 'आरओ (RO) सर्विस'; desc = 'आरओ से पानी नहीं आ रहा - फ़िल्टर बदलना होगा'; addr = 'कैलीबर प्लाजा क्षेत्र, राजपुरा, पंजाब'; }
        else if (job.id === 5) { type = 'गीज़र मरम्मत'; desc = 'गीज़र तापमान नियंत्रक (थर्मोस्टेट) काम नहीं कर रहा है'; addr = 'एयरोसिटी, मोहाली, पंजाब'; }
        else if (job.id === 6) { type = 'पाइप लीकेज'; desc = 'बाथरूम की दीवार में पानी का पाइप लीक हो रहा है'; addr = 'फ़ेज़ 7, मोहाली, पंजाब'; }
      } else if (lang.startsWith('mr')) {
        if (job.id === 1) { type = 'नळ दुरुस्ती'; desc = 'स्वयंपाकघरातील नळ खालून गळत आहे'; addr = 'मॉडेल टाऊन, राजपुरा, पंजाब'; }
        else if (job.id === 2) { type = 'गीझर इंस्टॉलेशन'; desc = '25L इलेक्ट्रिक गीझर फिटिंग आणि माउंटिंग'; addr = 'पटेल नगर, राजपुरा, पंजाब'; }
        else if (job.id === 3) { type = 'गीझर बिघाड'; desc = 'गीझर पाणी गरम करत नाही - तपासणी आणि दुरुस्ती आवश्यक'; addr = 'फोकल पॉईंट, राजपुरा, पंजाब'; }
        else if (job.id === 4) { type = 'आरओ (RO) सर्व्हिस'; desc = 'आरओमधून पाणी येत नाही - फिल्टर बदलणे आवश्यक'; addr = 'कॅलिबर प्लाझा परिसर, राजपुरा, पंजाब'; }
        else if (job.id === 5) { type = 'गीझर दुरुस्ती'; desc = 'गीझर तापमान नियंत्रण काम करत नाही'; addr = 'एरोसिटी, मोहाली, पंजाब'; }
        else if (job.id === 6) { type = 'पाइप लीकेज'; desc = 'बाथरूमच्या भिंतीतील पाण्याचा पाईप गळत आहे'; addr = 'फेज 7, मोहाली, पंजाब'; }
      } else if (lang.startsWith('ta')) {
        if (job.id === 1) { type = 'குழாய் பழுதுபார்ப்பு'; desc = 'சமையலறை குழாயின் அடியில் நீர் கசிகிறது'; addr = 'மாடல் டவுன், ராஜ்புரா, பஞ்சாப்'; }
        else if (job.id === 2) { type = 'கீசர் நிறுவல்'; desc = '25L எலக்ட்ரிக் கீசர் நிறுவல் மற்றும் பொருத்துதல்'; addr = 'படேல் நகர், ராஜ்புரா, பஞ்சாப்'; }
        else if (job.id === 3) { type = 'கீசர் பிரச்சனை'; desc = 'கீசர் தண்ணீரை சூடாக்குவதில்லை - ஆய்வு மற்றும் பழுதுபார்ப்பு தேவை'; addr = 'போக்கல் பாயிண்ட், ராஜ்புரா, பஞ்சாப்'; }
        else if (job.id === 4) { type = 'RO பராமரிப்பு'; desc = 'RO-வில் தண்ணீர் வரவில்லை - ஃபில்டர் மாற்ற வேண்டும்'; addr = 'காலிபர் பிளாசா பகுதி, ராஜ்புரா, பஞ்சாப்'; }
        else if (job.id === 5) { type = 'கீசர் பழுதுபார்ப்பு'; desc = 'கீசரின் வெப்பநிலை கட்டுப்படுத்தி வேலை செய்யவில்லை'; addr = 'ஏரோசிட்டி, மொஹாலி, பஞ்சாப்'; }
        else if (job.id === 6) { type = 'குழாய் கசிவு'; desc = 'குளியலறை சுவரில் உள்ள தண்ணீர் குழாய் கசிகிறது'; addr = 'பேஸ் 7, மொஹாலி, பஞ்சாப்'; }
      } else if (lang.startsWith('te')) {
        if (job.id === 1) { type = 'కుళాయి మరమ్మత్తు'; desc = 'వంటగది కుళాయి అడుగు భాగం నుండి నీరు కారుతోంది'; addr = 'మాడల్ టౌన్, రాజ్‌పురా, పంజాబ్'; }
        else if (job.id === 2) { type = 'గీజర్ ఇన్‌స్టాలేషన్'; desc = '25L ఎలక్ట్రిక్ గీజర్ ఇన్‌స్టాలేషన్ మరియు మౌంటింగ్'; addr = 'పటేల్ నగర్, రాజ్‌పురా, పంజాబ్'; }
        else if (job.id === 3) { type = 'గీజర్ పనిచేయడం లేదు'; desc = 'గీజర్ నీటిని వేడి చేయడం లేదు - తనిఖీ మరియు మరమ్మత్తు అవసరం'; addr = 'ఫోకల్ పాయింట్, రాజ్‌పురా, పంజాబ్'; }
        else if (job.id === 4) { type = 'RO నిర్వహణ'; desc = 'RO నుండి నీరు రావడం లేదు - ఫిల్టర్ మార్చాలి'; addr = 'కాలిబర్ ప్లాజా ప్రాంతం, రాజ్‌పురా, పంజాబ్'; }
        else if (job.id === 5) { type = 'గీజర్ మరమ్మత్తు'; desc = 'గీజర్ ఉష్ణోగ్రత నియంత్రణ సరిగ్గా పనిచేయడం లేదు'; addr = 'ఏరోసిటీ, మొహాలీ, పంజాబ్'; }
        else if (job.id === 6) { type = 'పైప్ లీకేజీ'; desc = 'బాత్రూమ్ గోడలో నీటి పైపు లీక్ అవుతోంది'; addr = 'ఫేజ్ 7, మొహాలీ, పంజాబ్'; }
      }

      return { ...job, type, description: desc, address: addr };
    });
  };

  const currentJobs = getLocalizedJobs();

  const handleAccept = (job: typeof BASE_JOBS_DATA[0]) => {
    setAcceptedJobs(prev => [...prev, job.id])
    window.dispatchEvent(new CustomEvent('addNotification', {
      detail: {
        title: '🛠️ Dispatch Route Activated',
        message: `You have accepted Job #${job.id}. Launching active operational desk and client communicator...`
      }
    }))
    navigate(`/technician/job-execution?id=${job.id}&type=${encodeURIComponent(job.type)}&desc=${encodeURIComponent(job.description)}&address=${encodeURIComponent(job.address)}&price=${encodeURIComponent(job.price)}&status=${encodeURIComponent(job.status)}`)
  }

  const handleDecline = (id: number) => {
    setDeclinedJobs(prev => [...prev, id])
    window.dispatchEvent(new CustomEvent('addNotification', {
      detail: {
        title: '❌ Job Declined',
        message: 'Job reassigned to the automated matching queue.'
      }
    }))
  }

  return (
    <SidebarLayout>
      <div className="flex flex-col gap-8 max-w-6xl mx-auto">
        
        {/* Header Section */}
        <div className="text-center py-6 border-b border-border/40 max-w-xl mx-auto flex flex-col gap-2">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">{t('tech.jobs.discover_work', 'Discover Work')}</span>
          <h1 className="font-luxury text-3xl font-black text-foreground">{t('tech.jobs.title')}</h1>
          <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
            {t('tech.jobs.subtitle')}
          </p>
        </div>

        {/* Filter / Sort options */}
        <div className="flex justify-between items-center px-2">
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{currentJobs.length - acceptedJobs.length - declinedJobs.length} {t('tech.jobs.jobs_found', 'Jobs Found')}</span>
          <div className="flex gap-4 text-xs font-bold text-muted-foreground">
            <button className="hover:text-primary transition uppercase tracking-widest">{t('tech.jobs.distance', 'Distance')}</button>
            <button className="hover:text-primary transition uppercase tracking-widest">{t('tech.jobs.price', 'Price')}</button>
            <button className="hover:text-primary transition uppercase tracking-widest">{t('tech.jobs.urgency_sort', 'Urgency')}</button>
          </div>
        </div>

        {/* Jobs List */}
        <div className="flex flex-col gap-4">
          {currentJobs.map((job) => {
            const isAccepted = acceptedJobs.includes(job.id)
            const isDeclined = declinedJobs.includes(job.id)
            return (
              <div 
                key={job.id} 
                className={`bg-card border border-border/60 p-5 rounded-2xl flex flex-col md:flex-row gap-6 md:items-center justify-between hover:shadow-lg transition-shadow ${isAccepted || isDeclined ? 'opacity-50 grayscale' : ''}`}
              >
                {/* Left Section: Type, Title, Location */}
                <div className="flex-1 flex flex-col gap-2">
                  <div className="flex items-center gap-3">
                    <span className="bg-muted px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-foreground border border-border/40 rounded-md">
                      {job.type}
                    </span>
                    {job.status === 'Urgent' && (
                      <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-destructive bg-destructive/10 px-2 py-1 rounded-md">
                        <AlertCircle className="w-3 h-3" /> {t('tech.jobs.urgent')}
                      </span>
                    )}
                  </div>
                  <p className="font-serif text-lg font-bold leading-snug text-foreground">{job.description}</p>
                  <div className="flex items-center gap-2 text-muted-foreground mt-1">
                    <MapPin className="w-4 h-4 shrink-0 text-primary" />
                    <span className="text-xs font-medium leading-relaxed">{job.address}</span>
                  </div>
                </div>

                {/* Middle Section: Price */}
                <div className="flex items-center md:px-8 md:border-x border-border/40 md:min-w-[160px]">
                  <div className="flex flex-col">
                    <span className="text-[9px] uppercase font-bold text-muted-foreground tracking-widest">{t('tech.jobs.est_price')}</span>
                    <span className="font-serif font-black text-lg text-green-600 mt-0.5">{job.price}</span>
                  </div>
                </div>

                {/* Right Section: Actions */}
                <div className="flex gap-2 md:min-w-[240px] flex-col sm:flex-row w-full md:w-auto mt-4 md:mt-0">
                  {isAccepted ? (
                    <button 
                      onClick={() => navigate(`/technician/job-execution?id=${job.id}&type=${encodeURIComponent(job.type)}&desc=${encodeURIComponent(job.description)}&address=${encodeURIComponent(job.address)}&price=${encodeURIComponent(job.price)}&status=${encodeURIComponent(job.status)}`)}
                      className="w-full py-3.5 text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 bg-green-600 text-white rounded-xl shadow hover:bg-green-700 transition active:scale-95"
                    >
                      <span>{t('tech.jobs.open_job_desk', '⚡ OPEN JOB DESK')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : isDeclined ? (
                    <button disabled className="w-full py-3 text-[10px] font-bold uppercase tracking-widest flex items-center justify-center gap-2 bg-muted text-muted-foreground border border-border rounded-xl cursor-not-allowed">
                      <XCircle className="w-4 h-4" /> {t('tech.jobs.declined')}
                    </button>
                  ) : (
                    <>
                      <button 
                        onClick={() => handleDecline(job.id)}
                        className="flex-1 py-3 text-[10px] font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors border border-border/60 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 rounded-xl"
                      >
                        {t('tech.jobs.decline_job')}
                      </button>
                      <button 
                        onClick={() => handleAccept(job)}
                        className="flex-1 py-3 text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all bg-foreground text-background hover:bg-primary hover:text-primary-foreground rounded-xl shadow active:scale-95"
                      >
                        {t('tech.jobs.accept_job')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {currentJobs.length === 0 && (
          <div className="text-center py-20 text-muted-foreground">
            <p className="text-sm font-bold uppercase tracking-widest">{t('tech.jobs.no_jobs_available', 'No jobs available at the moment')}</p>
          </div>
        )}

      </div>
    </SidebarLayout>
  )
}
