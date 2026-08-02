import React, { useState, useRef } from 'react'

interface ComparisonSliderProps {
  beforeImage: string
  afterImage: string
  beforeLabel?: string
  afterLabel?: string
}

export default function ComparisonSlider({
  beforeImage,
  afterImage,
  beforeLabel = "Before (Damaged)",
  afterLabel = "After (Repaired)"
}: Readonly<ComparisonSliderProps>) {
  const [sliderPosition, setSliderPosition] = useState(50)
  const containerRef = useRef<HTMLDivElement>(null)

  const handleMove = (clientX: number) => {
    if (!containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const x = clientX - rect.left
    let position = (x / rect.width) * 100
    if (position < 0) position = 0
    if (position > 100) position = 100
    setSliderPosition(position)
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (e.buttons === 1) { // Left click held down
      handleMove(e.clientX)
    }
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length > 0) {
      handleMove(e.touches[0].clientX)
    }
  }

  return (
    <div 
      ref={containerRef}
      className="relative w-full aspect-video rounded-3xl overflow-hidden select-none border border-border cursor-ew-resize"
      onMouseMove={handleMouseMove}
      onTouchMove={handleTouchMove}
    >
      {/* After (Repaired) - Base layer */}
      <div className="absolute inset-0 w-full h-full bg-black">
        <img 
          src={afterImage} 
          alt="After repair" 
          className={`absolute inset-0 w-full h-full object-cover ${afterImage === beforeImage ? 'opacity-90 saturate-[1.2] brightness-125 sepia-[0.1] hue-rotate-[15deg]' : ''}`}
          draggable={false}
        />
        {afterImage === beforeImage && (
          <div className="absolute inset-0 z-0 pointer-events-none flex flex-col items-center justify-center mix-blend-screen bg-green-500/10">
            {/* Grid overlay */}
            <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#0f0_1px,transparent_1px)] [background-size:24px_24px]" />
            {/* Scanning line animation */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-green-400 opacity-50 shadow-[0_0_15px_#0f0] animate-pulse" />
            {/* Holographic Target Box */}
            <div className="relative w-1/2 h-1/2 border border-green-400/50 flex items-center justify-center shadow-[inset_0_0_20px_rgba(0,255,0,0.1)] bg-green-400/5">
              <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-green-400" />
              <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-green-400" />
              <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-green-400" />
              <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-green-400" />
              <span className="bg-green-500/80 backdrop-blur text-white font-bold text-[8px] px-2 py-0.5 uppercase tracking-widest absolute -bottom-3 rounded-sm shadow border border-green-400/30">Digital AR Repair Plan</span>
            </div>
          </div>
        )}
      </div>
      <span className="absolute right-4 bottom-4 bg-black/80 border border-green-500/30 backdrop-blur text-green-400 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded">
        {afterImage === beforeImage ? "Simulated Repair" : afterLabel}
      </span>

      {/* Before (Damaged) - Clipped top layer */}
      <div 
        className="absolute inset-0 w-full h-full object-cover overflow-hidden"
        style={{ clipPath: `polygon(0 0, ${sliderPosition}% 0, ${sliderPosition}% 100%, 0 100%)` }}
      >
        <img 
          src={beforeImage} 
          alt="Before repair" 
          className="absolute inset-0 w-full h-full object-cover"
          style={{ width: containerRef.current?.getBoundingClientRect().width }}
          draggable={false}
        />
        <span className="absolute left-4 bottom-4 bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded">
          {beforeLabel}
        </span>
      </div>

      {/* Slider Handle Line */}
      <div 
        className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.5)] z-10"
        style={{ left: `${sliderPosition}%` }}
      >
        {/* Slider Handle Bubble */}
        <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 bg-white text-gray-900 rounded-full border-2 border-primary shadow-xl flex items-center justify-center font-bold text-xs select-none">
          ↔
        </div>
      </div>
    </div>
  )
}
