import React from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111111] flex items-center justify-center p-6 text-center">
      <div className="max-w-md flex flex-col items-center gap-4">
        <AlertCircle className="w-16 h-16 text-primary" />
        <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">Error</span>
        <h1 className="font-luxury text-3xl font-black tracking-tight">404 - Page Not Found</h1>
        <p className="text-[#111111]/60 font-medium">
          The page you are looking for does not exist or has been relocated.
        </p>
        <Link
          to="/"
          className="bg-black text-white font-bold text-[10px] uppercase tracking-wider py-3 px-8 hover:bg-gray-900 transition mt-2"
        >
          Return Home
        </Link>
      </div>
    </div>
  )
}
