import React from 'react'
import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="bg-[#111111] text-white border-t border-white/10 py-12 px-6">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8 text-center md:text-left">
        <div className="flex flex-col gap-2">
          <Link to="/" className="font-luxury text-2xl tracking-[0.25em] font-black text-white">
            FIXIT
          </Link>
          <p className="text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
            Luxury AI-Powered Home Diagnostics & Repair Archive
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-6 text-[11px] font-bold uppercase tracking-[0.2em] text-gray-300">
          <Link to="/client/diagnose" className="hover:text-amber-500 transition">AI Diagnosis</Link>
          <Link to="/client/installations" className="hover:text-amber-500 transition">Installations</Link>
          <Link to="/client/booking" className="hover:text-amber-500 transition">Book Services</Link>
          <Link to="/client/home-health" className="hover:text-amber-500 transition">Home Health</Link>
        </div>

        <div className="text-[10px] text-gray-500 font-medium tracking-wider uppercase">
          &copy; {new Date().getFullYear()} FIXIT Concierge. All Rights Reserved.
        </div>
      </div>
    </footer>
  )
}
