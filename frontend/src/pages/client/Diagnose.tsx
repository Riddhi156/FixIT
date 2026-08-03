import React, { useState, useEffect } from 'react'
import axios from 'axios'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Upload,
  Sparkles,
  AlertTriangle,
  Wrench,
  HelpCircle,
  Clock,
  BadgeCheck,
  ChevronRight,
  TrendingUp,
  ShieldCheck,
  RotateCcw,
  Trash2,
  Image as ImageIcon,
  MessageSquare,
  Send,
  CheckCircle2,
  Lightbulb
} from 'lucide-react'
import SidebarLayout from '@/components/common/SidebarLayout'
import VoiceRecorder from '@/components/diagnosis/VoiceRecorder'
import ComparisonSlider from '@/components/diagnosis/ComparisonSlider'
import DiyGuide from '@/components/diagnosis/DiyGuide'
import { API_BASE } from '@/lib/api'

interface PartItem {
  item: string
  qty: number
  unit_cost: number
  total_cost: number
}

interface DiagnosisResult {
  category: string
  issue: string
  severity: 'Low' | 'Medium' | 'High'
  confidence: number
  root_cause: string
  diy_possible: boolean
  parts_required: PartItem[]
  material_cost_total: number
  diy_guide: {
    source: 'ifixit' | 'ai_generated' | 'not_applicable'
    guideid: number | null
    title: string | null
    difficulty: string | null
    time_required: string | null
    url: string | null
    steps: string[]
  }
  professional_quote: {
    labor_estimate: number
    material_cost: number
    platform_margin_pct: number
    estimated_total: string
  }
  safety_warning: string
  preventive_maintenance?: string[]
}

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

const COMP_IMAGES: Record<string, { before: string; after: string }> = {
  plumbing: {
    before: "https://images.unsplash.com/photo-1504307651254-35680f356dfd?q=80&w=600&auto=format&fit=crop",
    after: "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?q=80&w=600&auto=format&fit=crop"
  },
  electrical: {
    before: "https://images.unsplash.com/photo-1621905251189-08b45d6a269e?q=80&w=600&auto=format&fit=crop",
    after: "https://images.unsplash.com/photo-1558224494-ef8b217500d6?q=80&w=600&auto=format&fit=crop"
  },
  default: {
    before: "https://images.unsplash.com/photo-1581578731548-c64695cc6952?q=80&w=600&auto=format&fit=crop",
    after: "https://images.unsplash.com/photo-1613545325278-f24b0cae1224?q=80&w=600&auto=format&fit=crop"
  }
}

export default function Diagnose() {
  const [imageFiles, setImageFiles] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<DiagnosisResult | null>(null)
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0)

  const { t, i18n } = useTranslation()
  const navigate = useNavigate()

  // AI Chat Follow-up states
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)

  const loadingMessages = [
    "Analyzing visual indicators...",
    "Scanning for known defect patterns...",
    "Checking repair guides for likely fixes...",
    "Estimating material & labor pricing matrix...",
    "Generating safety warnings & root cause analysis...",
    "Formatting final AI diagnosis report..."
  ]

  useEffect(() => {
    let interval: NodeJS.Timeout
    if (loading) {
      interval = setInterval(() => {
        setLoadingMsgIdx((prev) => (prev + 1) % loadingMessages.length)
      }, 2500)
    } else {
      setLoadingMsgIdx(0)
    }
    return () => clearInterval(interval)
  }, [loading])

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files) return

    const newFiles: File[] = []
    const newPreviews: string[] = []

    Array.from(files).forEach((file) => {
      if (file.size > 5 * 1024 * 1024) {
        setError("Skipped files larger than 5MB.")
        return
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setError("Only JPEG, PNG, and WebP formats are supported.")
        return
      }
      newFiles.push(file)
      newPreviews.push(URL.createObjectURL(file))
    })

    if (imageFiles.length + newFiles.length > 3) {
      setError("Maximum limit of 3 photos reached.")
      return
    }

    setImageFiles(prev => [...prev, ...newFiles])
    setPreviews(prev => [...prev, ...newPreviews])
    setError(null)
  }

  const removeFile = (idx: number) => {
    setImageFiles(prev => prev.filter((_, i) => i !== idx))
    setPreviews(prev => prev.filter((_, i) => i !== idx))
  }

  const handleReset = () => {
    setImageFiles([])
    setPreviews([])
    setDescription('')
    setResult(null)
    setError(null)
    setChatMessages([])
  }

  const handleSubmit = async () => {
    if (imageFiles.length === 0 && !description.trim()) {
      setError("Please upload a photo or enter a text description of the issue.")
      return
    }
    setLoading(true)
    setError(null)
    setResult(null)
    setChatMessages([])

    try {
      const formData = new FormData()
      if (imageFiles.length > 0) {
        formData.append("image", imageFiles[0])
      }
      formData.append("description", description)
      formData.append("language", i18n.language)

      const response = await axios.post(`${API_BASE}/api/diagnose`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      })

      setResult(response.data)
      sessionStorage.setItem('activeDiagnosis', JSON.stringify({
        issue: response.data.issue,
        category: response.data.category,
        labor: response.data.professional_quote?.labor_estimate,
        material: response.data.professional_quote?.material_cost,
        image: previews[0] || null
      }))
    } catch (err: any) {
      console.error("Diagnosis error:", err)
      const msg = err.response?.data?.error || err.response?.data?.detail || err.message || "Failed to analyze problem. Please try again."
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!chatInput.trim() || chatLoading) return

    const userMsg = chatInput.trim()
    setChatInput('')
    const updatedMessages: ChatMessage[] = [...chatMessages, { role: 'user', content: userMsg }]
    setChatMessages(updatedMessages)
    setChatLoading(true)

    try {
      const res = await axios.post(`${API_BASE}/api/ai-chat`, {
        messages: updatedMessages,
        issue_context: result ? `${result.category} - ${result.issue}: ${result.root_cause}` : description,
        language: i18n.language
      })
      if (res.data?.reply) {
        setChatMessages(prev => [...prev, { role: 'assistant', content: res.data.reply }])
      }
    } catch (err: any) {
      console.error("Chat error:", err)
      setChatMessages(prev => [...prev, { role: 'assistant', content: "Failed to fetch response. Please try again." }])
    } finally {
      setChatLoading(false)
    }
  }

  const getSeverityColor = (severity: string) => {
    if (severity === 'High') return 'bg-red-500/10 text-red-600 border-red-500/20'
    if (severity === 'Medium') return 'bg-amber-500/10 text-amber-600 border-amber-500/20'
    return 'bg-green-500/10 text-green-600 border-green-500/20'
  }

  const catKey = result?.category?.toLowerCase() || 'default'
  const defaultCompImages = COMP_IMAGES[catKey] || COMP_IMAGES.default

  // Dynamically generate the comparison images if the user uploaded a photo
  let finalBeforeImage = defaultCompImages.before
  let finalAfterImage = defaultCompImages.after

  if (previews.length > 0) {
    finalBeforeImage = previews[0] // Use the actual uploaded image
    // For a perfect geometric match, we use the EXACT SAME image for the 'After' state.
    // The ComparisonSlider component will detect this and automatically overlay a digital AR 'Repair Simulation' effect.
    finalAfterImage = previews[0]
  }

  return (
    <SidebarLayout>
      <div className="flex flex-col gap-8 max-w-6xl mx-auto">

        {/* Page Header */}
        <div className="max-w-4xl mx-auto flex flex-col items-center justify-center h-full text-center px-4">
          <span className="text-[10px] font-bold tracking-[0.3em] uppercase text-primary mb-2 bg-primary/10 px-3 py-1">AI POWERED</span>
          <h1 className="font-luxury text-4xl md:text-5xl font-black tracking-[0.1em] text-foreground mb-4 uppercase">
            {t('diagnose.title')}
          </h1>
          <p className="text-xs font-semibold text-muted-foreground max-w-lg tracking-wider">
            {t('diagnose.subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* ── Input Section (Form) ── */}
          <div className="lg:col-span-5 bg-card border border-border/60 p-6 rounded-none flex flex-col gap-6">
            <h3 className="font-luxury text-sm font-black tracking-widest border-b border-border/40 pb-3">{t('diagnose.input_params')}</h3>

            {/* Photo Uploader */}
            <div className="flex flex-col gap-3">
              <label className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">{t('diagnose.upload_photos')}</label>

              {previews.length < 3 && (
                <label className="border-2 border-dashed border-border/80 hover:border-foreground p-6 rounded-none flex flex-col items-center justify-center cursor-pointer transition bg-muted">
                  <Upload className="w-6 h-6 text-foreground/50 mb-2" />
                  <span className="text-xs font-bold text-foreground uppercase tracking-wider">{t('diagnose.select_files')}</span>
                  <span className="text-[9px] text-muted-foreground mt-0.5 font-semibold">JPEG, PNG, WebP up to 5MB</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleFilesChange}
                    className="hidden"
                  />
                </label>
              )}

              {/* Thumbnail list */}
              {previews.length > 0 && (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-3 gap-2 mt-1">
                    {previews.map((url, idx) => (
                      <div key={idx} className="relative aspect-square border border-border overflow-hidden group">
                        <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removeFile(idx)}
                          className="absolute top-1 right-1 bg-foreground/80 text-background p-1 hover:bg-red-600 transition"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        {idx === 0 && (
                          <span className="absolute bottom-1 left-1 bg-foreground text-background text-[7px] font-bold px-1 py-0.5 uppercase tracking-wider">
                            Primary
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                  {!result && !loading && (
                    <button
                      type="button"
                      onClick={handleSubmit}
                      className="w-full bg-foreground text-background hover:bg-foreground/90 font-black text-xs tracking-[0.15em] uppercase py-3.5 shadow-md flex items-center justify-center gap-2 transition border border-border/50 animate-bounce mt-1"
                    >
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>CLICK HERE TO DIAGNOSE PHOTO</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Text description */}
            <div className="flex flex-col gap-2">
              <label className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">{t('diagnose.context_details')}</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the issue (e.g. Boiler is dripping water from relief valve...)"
                className="w-full border border-border/60 bg-muted p-3 text-xs focus:outline-none focus:border-foreground min-h-[100px] font-medium resize-none"
              />
            </div>

            {/* Voice Recording Assistant */}
            <div className="flex flex-col gap-2">
              <label className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">{t('diagnose.voice_desc')}</label>
              <VoiceRecorder onTranscript={(text) => setDescription(prev => prev ? `${prev} ${text}` : text)} />
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Action buttons */}
            <div className="flex gap-2 pt-2">
              {(previews.length > 0 || description || result) && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="p-3 border border-border/80 hover:bg-muted text-foreground transition"
                  title="Reset inputs"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={handleSubmit}
                disabled={loading || (imageFiles.length === 0 && !description.trim())}
                className="flex-1 bg-foreground text-background hover:bg-foreground/90 font-bold text-[10px] tracking-[0.2em] uppercase py-3 rounded-none disabled:opacity-50 transition flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                {t('diagnose.btn_diagnose')}
              </button>
            </div>
          </div>

          {/* ── Diagnostic Results (Output) ── */}
          <div className="lg:col-span-7 bg-card border border-border/60 p-6 rounded-none min-h-[400px] flex flex-col gap-6">
            <h3 className="font-luxury text-sm font-black tracking-widest border-b border-border/40 pb-3">{t('diagnose.analysis_summary')}</h3>

            {/* Empty State */}
            {!result && !loading && (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-muted-foreground">
                <Sparkles className="w-10 h-10 mb-3 text-foreground/30" />
                <p className="font-luxury text-xs font-black tracking-wider text-foreground">{t('diagnose.waiting')}</p>
                <p className="text-[11px] mt-1 max-w-sm font-semibold">{t('diagnose.waiting_desc')}</p>
              </div>
            )}

            {/* Loading State */}
            {loading && (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-4">
                <div className="w-8 h-8 border-2 border-muted border-t-foreground rounded-full animate-spin"></div>
                <div className="flex flex-col gap-1">
                  <p className="font-luxury text-xs font-black tracking-wider text-foreground">Diagnosing Issue</p>
                  <p className="text-[10px] text-muted-foreground animate-pulse font-semibold">{loadingMessages[loadingMsgIdx]}</p>
                </div>
              </div>
            )}

            {/* Results Rendering */}
            {result && (
              <div className="flex flex-col gap-6">

                {/* Header Stats */}
                <div className="border-b border-border/40 pb-5 flex flex-wrap gap-4 justify-between items-center">
                  <div>
                    <span className="text-[9px] uppercase font-bold text-muted-foreground tracking-widest">{result.category}</span>
                    <h2 className="font-luxury text-xl font-extrabold tracking-tight mt-0.5">{result.issue}</h2>
                  </div>

                  {/* Gauge Confidence */}
                  <div className="flex items-center gap-3">
                    <div className="relative w-12 h-12 flex items-center justify-center">
                      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                        <path className="text-muted" strokeWidth="3" stroke="currentColor" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                        <path className="text-foreground" strokeDasharray={`${result.confidence * 100}, 100`} strokeWidth="3" strokeLinecap="round" stroke="currentColor" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                      </svg>
                      <span className="absolute text-[10px] font-black">{Math.round(result.confidence * 100)}%</span>
                    </div>
                    <div className="flex flex-col">
                      <span className={`px-2.5 py-0.5 text-[9px] font-extrabold rounded-none border uppercase tracking-wider ${getSeverityColor(result.severity)}`}>
                        {result.severity} Urgency
                      </span>
                    </div>
                  </div>
                </div>

                {/* Root Cause Card */}
                <div className="bg-muted border border-border/60 p-4 rounded-none">
                  <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Detected Root Cause</p>
                  <p className="text-xs font-semibold leading-relaxed">{result.root_cause}</p>
                </div>

                {/* Safety Warning */}
                {result.safety_warning && (
                  <div className="bg-red-50 border border-red-200 p-4 rounded-none flex items-start gap-3 text-red-600">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="text-[11px] font-medium">
                      <p className="font-bold uppercase tracking-wider">Safety Hazard Warning</p>
                      <p className="mt-1 leading-relaxed">{result.safety_warning}</p>
                    </div>
                  </div>
                )}

                {/* Before/After Repair Comparison */}
                <div className="flex flex-col gap-3">
                  <h4 className="text-[10px] uppercase font-bold tracking-[0.15em] text-foreground">Resolved Fix Comparison Preview</h4>
                  <ComparisonSlider beforeImage={finalBeforeImage} afterImage={finalAfterImage} />
                </div>

                {/* Parts Requirement checklist */}
                {result.parts_required?.length > 0 && (
                  <div className="flex flex-col gap-3">
                    <h4 className="text-[10px] uppercase font-bold tracking-[0.15em] text-foreground">Required Material Checklist</h4>
                    <div className="border border-border/60 rounded-none overflow-hidden divide-y divide-border/40">
                      {result.parts_required.map((p, idx) => (
                        <div key={idx} className="flex justify-between items-center p-3 text-xs bg-muted odd:bg-card">
                          <span className="font-semibold">{p.item}</span>
                          <span className="text-muted-foreground font-medium">Qty: {p.qty} · ₹{p.total_cost}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-right text-xs font-bold text-muted-foreground">
                      Material Total Cost: <span className="text-foreground">₹{result.material_cost_total}</span>
                    </p>
                  </div>
                )}

                {/* Pricing / Estimates */}
                {result.professional_quote && (
                  <div className="bg-muted border border-border/60 p-5 rounded-none flex justify-between items-center">
                    <div>
                      <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Service Quote Estimate</p>
                      <p className="text-3xl font-black text-foreground mt-1 font-serif">₹{result.professional_quote.labor_estimate + result.professional_quote.material_cost}</p>
                      <p className="text-[9px] text-muted-foreground mt-1.5 font-semibold">
                        Labor: ₹{result.professional_quote.labor_estimate} + Parts: ₹{result.professional_quote.material_cost}
                      </p>
                    </div>
                    <Link
                      to={`/booking?autoMatch=true&labor=${result.professional_quote.labor_estimate}&material=${result.professional_quote.material_cost}&issue=${encodeURIComponent(result.issue)}`}
                      className="bg-foreground text-background font-bold text-[10px] uppercase tracking-wider py-3 px-5 hover:bg-foreground/90 transition flex items-center gap-1"
                    >
                      Book Specialist <ChevronRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}

                {/* Preventive Maintenance Suggestions */}
                {result.preventive_maintenance && result.preventive_maintenance.length > 0 && (
                  <div className="bg-muted border border-border/60 p-5 flex flex-col gap-3">
                    <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] flex items-center gap-1.5 text-foreground">
                      <Lightbulb className="w-4 h-4" /> Preventive Maintenance Suggestions
                    </h4>
                    <div className="flex flex-col gap-2 text-xs font-semibold text-muted-foreground">
                      {result.preventive_maintenance.map((tip, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-foreground shrink-0 mt-0.5" />
                          <span>{tip}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* DIY Steps & Safety Gate */}
                <DiyGuide
                  diyPossible={result.diy_possible}
                  severity={result.severity}
                  safetyWarning={result.safety_warning}
                  diyData={result.diy_guide}
                  parts={result.parts_required}
                />

                {/* ── Interactive AI Assistant Chat ── */}
                <div className="border-t border-border/40 pt-6 flex flex-col gap-4">
                  <h4 className="font-luxury text-xs font-black tracking-widest uppercase flex items-center gap-2">
                    <MessageSquare className="w-4 h-4" /> Ask AI Repair Assistant
                  </h4>

                  {chatMessages.length > 0 && (
                    <div className="flex flex-col gap-3 max-h-60 overflow-y-auto p-4 bg-muted border border-border/60">
                      {chatMessages.map((m, idx) => (
                        <div
                          key={idx}
                          className={`p-3 text-xs leading-relaxed ${m.role === 'user'
                            ? 'bg-foreground text-background self-end max-w-[80%]'
                            : 'bg-card border border-border/60 text-foreground self-start max-w-[90%]'
                            }`}
                        >
                          <p className="font-semibold whitespace-pre-line">{m.content}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleSendChatMessage} className="flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Ask follow-up questions (e.g. What tools are needed? Is it safe?)"
                      className="flex-1 border border-border/60 bg-card p-3 text-xs focus:outline-none focus:border-foreground font-semibold"
                    />
                    <button
                      type="submit"
                      disabled={chatLoading || !chatInput.trim()}
                      className="bg-foreground text-background hover:bg-foreground/90 px-5 py-3 font-bold text-[10px] uppercase tracking-wider disabled:opacity-40 flex items-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" /> Send
                    </button>
                  </form>
                </div>

              </div>
            )}

          </div>

        </div>

      </div>
    </SidebarLayout>
  )
}
