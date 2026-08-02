import React, { useState } from 'react'
import { CheckSquare, Square, AlertTriangle, ShieldCheck, Clock, Hammer, ClipboardList, BookOpen, AlertOctagon, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface PartItem {
  item: string
  qty: number
  unit_cost: number
  total_cost: number
}

interface DiyGuideProps {
  diyPossible: boolean
  severity: 'Low' | 'Medium' | 'High'
  safetyWarning?: string
  diyData: {
    source: 'ifixit' | 'ai_generated' | 'not_applicable'
    title: string | null
    difficulty: string | null
    time_required: string | null
    steps: string[]
  }
  parts: PartItem[]
}

export default function DiyGuide({
  diyPossible,
  severity,
  safetyWarning,
  diyData,
  parts
}: Readonly<DiyGuideProps>) {
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({})

  const toggleStep = (idx: number) => {
    setCompletedSteps(prev => ({
      ...prev,
      [idx]: !prev[idx]
    }))
  }

  // Safety Blocker evaluation
  const shouldBlockDiy = !diyPossible || severity === 'High'

  if (shouldBlockDiy) {
    return (
      <div className="bg-red-500/5 border border-red-500/20 p-6 rounded-none flex flex-col gap-4">
        <div className="flex items-center gap-3 text-red-500">
          <div className="w-10 h-10 bg-red-500/10 rounded-none flex items-center justify-center shrink-0">
            <AlertOctagon className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-luxury text-xs font-black tracking-wider text-red-600">DIY Prohibited</h4>
            <p className="text-[10px] text-muted-foreground mt-0.5 font-semibold">Specialized technician licenses required.</p>
          </div>
        </div>

        <div className="text-xs leading-relaxed text-red-600 dark:text-red-400 font-semibold">
          <p>
            This repair is marked as <span className="font-bold underline">{severity} Severity</span>. 
            Attempting this fix without specialized equipment may cause:
          </p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li>Violation of local health codes and regulations.</li>
            <li>Voiding appliance warranty and insurance policies.</li>
            <li>Property damage or high-voltage shock hazards.</li>
          </ul>
        </div>

        {safetyWarning && (
          <div className="bg-red-500/10 p-3.5 rounded-none text-xs text-red-500 border border-red-500/20 font-bold leading-normal">
            ⚠ Safety Notice: {safetyWarning}
          </div>
        )}

        <div className="border-t border-border/40 pt-4 mt-2">
          <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mb-3">Next Action Step:</p>
          <a
            href="/client/booking"
            className="w-full text-center inline-block bg-foreground hover:bg-transparent hover:text-foreground border border-foreground text-background font-bold text-[10px] tracking-[0.2em] uppercase py-4 px-6 rounded-none transition duration-300"
          >
            Dispatch Certified Technician
          </a>
        </div>
      </div>
    )
  }

  const stepsCount = diyData.steps.length
  const completedCount = Object.values(completedSteps).filter(Boolean).length
  const completionPercentage = stepsCount > 0 ? Math.round((completedCount / stepsCount) * 100) : 0

  return (
    <div className="flex flex-col gap-6">
      
      {/* Time & Difficulty header */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-muted border border-border/60 p-4 rounded-none flex items-center gap-3">
          <Clock className="w-5 h-5 text-foreground" />
          <div>
            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Estimated Time</p>
            <p className="text-xs font-bold">{diyData.time_required || '30 - 45 mins'}</p>
          </div>
        </div>
        <div className="bg-muted border border-border/60 p-4 rounded-none flex items-center gap-3">
          <Hammer className="w-5 h-5 text-foreground" />
          <div>
            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Difficulty Level</p>
            <p className="text-xs font-bold capitalize">{diyData.difficulty || 'Medium'}</p>
          </div>
        </div>
      </div>

      {/* Required tools indicator */}
      <div className="bg-card border border-border/60 p-5 rounded-none flex flex-col gap-3">
        <h4 className="font-luxury text-[11px] font-black tracking-widest flex items-center gap-2 border-b border-border/40 pb-2.5">
          Required Tools Checklist
        </h4>
        <div className="flex flex-wrap gap-2">
          <span className="text-[10px] bg-muted border border-border/60 px-3 py-1 rounded-none font-bold uppercase tracking-wider text-muted-foreground">Pipe Wrench</span>
          <span className="text-[10px] bg-muted border border-border/60 px-3 py-1 rounded-none font-bold uppercase tracking-wider text-muted-foreground">Teflon Sealing Tape</span>
          <span className="text-[10px] bg-muted border border-border/60 px-3 py-1 rounded-none font-bold uppercase tracking-wider text-muted-foreground">Adjustable Spanner</span>
          <span className="text-[10px] bg-muted border border-border/60 px-3 py-1 rounded-none font-bold uppercase tracking-wider text-muted-foreground">Bucket & Sponge</span>
        </div>
        <p className="text-[10px] text-muted-foreground font-semibold mt-1">
          Tip: Ensure primary water valves are fully shut off before starting work.
        </p>
      </div>

      {/* Interactive Step checklist */}
      <div className="flex flex-col gap-4">
        <div className="flex justify-between items-center">
          <h4 className="font-luxury text-[11px] font-black tracking-widest flex items-center gap-2">
            Interactive DIY Guide
          </h4>
          <span className="text-[10px] font-bold text-foreground uppercase tracking-wider">{completionPercentage}% Completed</span>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-1 bg-muted rounded-none overflow-hidden">
          <div 
            className="h-full bg-foreground transition-all duration-300"
            style={{ width: `${completionPercentage}%` }}
          />
        </div>

        <div className="flex flex-col gap-2">
          {diyData.steps.map((step, idx) => {
            const isDone = !!completedSteps[idx]
            return (
              <div 
                key={idx} 
                onClick={() => toggleStep(idx)}
                className={`flex gap-3 items-start p-3 rounded-none border transition cursor-pointer ${
                  isDone 
                    ? 'bg-muted/40 border-border text-muted-foreground line-through' 
                    : 'bg-card border-border hover:border-foreground/45 text-foreground'
                }`}
              >
                <button type="button" className="mt-0.5 shrink-0 text-foreground">
                  {isDone ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                </button>
                <div className="text-xs leading-relaxed font-semibold">
                  <span className="text-muted-foreground mr-1.5 uppercase font-bold tracking-wider text-[10px]">Step {idx + 1}:</span>
                  <span className="text-foreground">{step}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* printable report CTA */}
      <div className="border-t border-border/40 pt-4 flex gap-2">
        <button
          onClick={() => window.print()}
          className="w-full border border-foreground hover:bg-foreground hover:text-background font-bold text-[10px] tracking-[0.2em] uppercase py-4 px-6 rounded-none transition duration-300 flex items-center justify-center gap-2"
        >
          <Printer className="w-4 h-4" />
          Print PDF Diagnosis Report
        </button>
      </div>

    </div>
  )
}
