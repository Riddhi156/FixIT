import React, { useState, useEffect, useRef } from 'react'
import { Mic, Square, Sparkles } from 'lucide-react'

interface VoiceRecorderProps {
  onTranscript: (text: string) => void
}

export default function VoiceRecorder({ onTranscript }: Readonly<VoiceRecorderProps>) {
  const [isRecording, setIsRecording] = useState(false)
  const [waveHeights, setWaveHeights] = useState<number[]>([4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4])
  const animationRef = useRef<number | null>(null)

  const recognitionRef = useRef<any>(null)

  const onTranscriptRef = useRef(onTranscript)

  useEffect(() => {
    onTranscriptRef.current = onTranscript
  }, [onTranscript])

  const toggleRecording = () => {
    if (isRecording) {
      // Stop recording
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop()
        } catch (e) {
          console.error(e)
        }
      }
      setIsRecording(false)
      
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    } else {
      // Start recording
      const SpeechRecognition = window.SpeechRecognition || (window as any).webkitSpeechRecognition
      if (!SpeechRecognition) {
        alert("Speech recognition is not supported in this browser.")
        return
      }

      const recognition = new SpeechRecognition()
      // continuous = true means it won't automatically stop when the user pauses speaking
      recognition.continuous = true
      recognition.interimResults = true

      recognition.onresult = (event: any) => {
        let finalTranscript = ''
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript
          }
        }
        if (finalTranscript) {
          // Add a space to separate from existing text cleanly
          onTranscriptRef.current(finalTranscript.trim() + " ")
        }
      }

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error)
        if (event.error === 'not-allowed') {
          alert("Microphone access was denied. Please allow microphone access in your browser.")
        }
        setIsRecording(false)
      }

      recognition.onend = () => {
        setIsRecording(false)
      }

      try {
        recognition.start()
        recognitionRef.current = recognition
        setIsRecording(true)
      } catch (err) {
        console.error("Failed to start recording:", err)
      }
    }
  }

  // Animate mock waveform
  useEffect(() => {
    if (!isRecording) return

    const updateWaves = () => {
      setWaveHeights(Array.from({ length: 15 }, () => Math.floor(Math.random() * 24) + 4))
      animationRef.current = requestAnimationFrame(updateWaves)
    }

    animationRef.current = requestAnimationFrame(updateWaves)

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [isRecording])

  return (
    <div 
      onClick={toggleRecording}
      className={`border border-border/60 p-4 rounded-none flex items-center gap-4 transition duration-300 cursor-pointer ${isRecording ? 'bg-red-500/5 border-red-500/30' : 'bg-muted hover:border-foreground'}`}
    >
      {/* Record Button */}
      <button
        type="button"
        className={`w-12 h-12 rounded-none flex items-center justify-center transition shrink-0 border ${
          isRecording 
            ? 'bg-red-500 border-red-500 text-background animate-pulse' 
            : 'bg-foreground border-foreground text-background hover:bg-transparent hover:text-foreground'
        }`}
        title={isRecording ? "Stop recording" : "Record voice"}
      >
        {isRecording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
      </button>

      {/* Status indicator */}
      <div className="flex-1 flex flex-col justify-center h-12">
        {isRecording ? (
          <div className="flex flex-col gap-2 justify-center h-full">
            <span className="text-[10px] text-red-500 font-bold uppercase tracking-[0.2em]">
              Listening...
            </span>
            <div className="flex items-end gap-1 h-6">
              {waveHeights.map((h, i) => (
                <div 
                  key={i} 
                  className="w-1.5 bg-red-500 transition-all duration-75"
                  style={{ height: `${h}px` }}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 justify-center h-full">
            <span className="text-xs font-bold uppercase tracking-wider text-foreground">
              Smart Voice Diagnostics
            </span>
            <span className="text-[10px] text-muted-foreground font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-primary" /> Tap microphone to describe the issue out loud
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
