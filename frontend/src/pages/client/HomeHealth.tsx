import React, { useState, useEffect } from 'react'
import axios from 'axios'
import {
  Heart, 
  Plus, 
  Trash2, 
  Activity, 
  ShieldCheck, 
  AlertTriangle, 
  Gauge, 
  Clock, 
  Zap, 
  Droplet,
  Smartphone,
  CheckCircle,
  TrendingUp,
  FileSpreadsheet
} from 'lucide-react'
import SidebarLayout from '@/components/common/SidebarLayout'
import { useAuthStore } from '@/store/authStore'
import { useTranslation } from 'react-i18next'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { API_BASE } from '@/lib/api'

interface Appliance {
  id: number
  name: string
  category: string
  purchase_date: string
  warranty_expiry: string
  health_score: number
  telemetry_status: string
}

interface IotSensor {
  id: number
  device_type: string
  current_value: number
  status: string
}

export default function HomeHealth() {
  const { t } = useTranslation()
  const { user } = useAuthStore()
  
  // Appliance Inventory
  const [appliances, setAppliances] = useState<Appliance[]>([])
  const [showAddForm, setShowAddForm] = useState(false)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('Kitchen')
  const [purchaseDate, setPurchaseDate] = useState('')
  const [warrantyExpiry, setWarrantyExpiry] = useState('')

  // IoT Sensor Telemetry
  const [sensors, setSensors] = useState<IotSensor[]>([])
  const [chartData, setChartData] = useState<{ time: string; power: number; water: number }[]>([])

  const fetchInventory = () => {
    axios.get(`${API_BASE}/api/appliances`)
      .then(res => setAppliances(res.data))
      .catch(err => console.error("Error loading appliances:", err))
  }

  const fetchTelemetry = () => {
    axios.get(`${API_BASE}/api/iot-telemetry`)
      .then(res => {
        setSensors(res.data)
        
        const powerSensor = res.data.find((s: any) => s.device_type === 'energy_monitor')
        const waterSensor = res.data.find((s: any) => s.device_type === 'water_flow')
        
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        
        setChartData(prev => {
          const updated = [...prev, {
            time: now,
            power: powerSensor ? powerSensor.current_value : 1.2,
            water: waterSensor ? waterSensor.current_value : 12.0
          }]
          if (updated.length > 8) updated.shift()
          return updated
        })
      })
      .catch(err => console.error("Error loading telemetry:", err))
  }

  // Initial load
  useEffect(() => {
    fetchInventory()
    fetchTelemetry()

    const interval = setInterval(fetchTelemetry, 4000)
    return () => clearInterval(interval)
  }, [])

  const handleAddAppliance = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name) return

    axios.post(`${API_BASE}/api/appliances`, {
      property_id: user?.properties[0]?.id || 1,
      name,
      category,
      purchase_date: purchaseDate,
      warranty_expiry: warrantyExpiry
    })
    .then(() => {
      fetchInventory()
      setName('')
      setPurchaseDate('')
      setWarrantyExpiry('')
      setShowAddForm(false)
    })
    .catch(err => console.error("Error adding appliance:", err))
  }

  const handleDeleteAppliance = (id: number) => {
    axios.delete(`${API_BASE}/api/appliances/${id}`)
      .then(() => fetchInventory())
      .catch(err => console.error(err))
  }

  const leakSensor = sensors.find(s => s.device_type === 'leak_detector')
  const hasLeak = leakSensor && leakSensor.status === 'leak_detected'

  const avgHealth = appliances.length > 0 
    ? Math.round(appliances.reduce((acc, a) => acc + a.health_score, 0) / appliances.length)
    : 95

  return (
    <SidebarLayout>
      <div className="flex flex-col gap-8 max-w-6xl mx-auto">
        
        {/* Page Header */}
        <div className="text-center py-6 border-b border-border/40 max-w-xl mx-auto flex flex-col gap-2">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-primary">Smart Living</span>
          <h1 className="font-luxury text-3xl font-black text-foreground">{t('nav.home_health', 'HOME HEALTH & IOT')}</h1>
          <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
            {t('home_health.subtitle')}
          </p>
        </div>



        <div className="flex flex-col items-center justify-center w-full">
          <div className="w-full max-w-4xl flex flex-col gap-6">
            
            {/* Appliance inventory card */}
            <div className="bg-card border border-border/60 p-6 flex flex-col gap-4">
              <div className="flex justify-between items-center border-b border-border/40 pb-3">
                <h3 className="font-luxury text-[11px] font-black tracking-widest">{t('home_health.inventory')}</h3>
              </div>

              {/* Add Appliance form */}
              {showAddForm && (
                <form onSubmit={handleAddAppliance} className="p-5 bg-muted border border-border/60 flex flex-col gap-4 mb-2">
                  <h4 className="font-bold text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Register Appliance</h4>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-semibold">
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">Appliance Model / Name</label>
                      <input 
                        type="text" 
                        placeholder="e.g. Samsung Inverter Fridge" 
                        value={name} 
                        onChange={(e) => setName(e.target.value)}
                        className="border border-border/60 bg-card p-2.5 focus:outline-none focus:border-foreground text-xs"
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">Category</label>
                      <select 
                        value={category} 
                        onChange={(e) => setCategory(e.target.value)}
                        className="border border-border/60 bg-card p-2.5 focus:outline-none focus:border-foreground font-bold text-xs"
                      >
                        <option value="Kitchen">Kitchen</option>
                        <option value="HVAC">AC / HVAC</option>
                        <option value="Laundry">Laundry</option>
                        <option value="Plumbing">Plumbing</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-semibold">
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">Warranty Start Date</label>
                      <input 
                        type="date" 
                        value={purchaseDate} 
                        onChange={(e) => setPurchaseDate(e.target.value)}
                        className="border border-border/60 bg-card p-2.5 focus:outline-none focus:border-foreground text-xs"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">Warranty End Date</label>
                      <input 
                        type="date" 
                        value={warrantyExpiry} 
                        onChange={(e) => setWarrantyExpiry(e.target.value)}
                        className="border border-border/60 bg-card p-2.5 focus:outline-none focus:border-foreground font-bold text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex justify-between items-center mt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="text-muted-foreground font-bold text-[10px] uppercase tracking-wider hover:text-foreground"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="bg-foreground text-background font-bold py-3 px-6 hover:bg-foreground/90 transition text-[10px] uppercase tracking-[0.2em]"
                    >
                      Confirm Registration
                    </button>
                  </div>
                </form>
              )}

              {/* Appliances list table */}
              {appliances.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {appliances.map((a) => (
                    <div key={a.id} className="p-4 bg-muted border border-border/60 flex justify-between items-center gap-4 hover:border-foreground/30 transition">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-xs uppercase tracking-wider">{a.name}</h4>
                          <span className="text-[8px] bg-muted px-2 py-0.5 font-bold uppercase text-muted-foreground border border-border/60 tracking-wider">
                            {a.category}
                          </span>
                        </div>
                        <p className="text-[10px] text-muted-foreground font-semibold flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3" /> Warranty Start: {a.purchase_date || 'N/A'} · Warranty End: {a.warranty_expiry || 'N/A'}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <span className="text-xs font-black">{a.health_score}%</span>
                          <span className="text-[8px] block text-muted-foreground font-bold uppercase tracking-wider">{a.telemetry_status}</span>
                        </div>
                        <button 
                          onClick={() => handleDeleteAppliance(a.id)}
                          className="text-muted-foreground hover:text-red-600 p-1.5 hover:bg-muted/80 transition"
                          title="Delete Appliance"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center p-8 text-muted-foreground border border-dashed border-border/60 flex flex-col items-center mb-2">
                  <FileSpreadsheet className="w-8 h-8 mb-2 opacity-30" />
                  <p className="font-bold text-xs uppercase tracking-wider">No registered appliances</p>
                  <p className="text-[10px] mt-0.5">Click Add Appliance to begin tracking appliance warranties and telemetry health.</p>
                </div>
              )}

              {!showAddForm && (
                <div className="flex justify-end mt-2 pt-2 border-t border-border/40">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="bg-foreground text-background font-bold px-5 py-3 rounded-none hover:bg-foreground/90 transition text-[10px] uppercase tracking-wider flex items-center gap-2"
                  >
                    <Plus className="w-3 h-3" /> Add Appliance
                  </button>
                </div>
              )}

            </div>
          </div>
        </div>

      </div>
    </SidebarLayout>
  )
}
