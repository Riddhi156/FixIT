import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Star, Clock, X, Check, ShieldCheck, ThumbsUp, Wallet, ShoppingCart, Info, Search, ChevronRight
} from 'lucide-react';
import SidebarLayout from '@/components/common/SidebarLayout';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

// ─── TYPES & DATA ─────────────────────────────────────────────────────────────

interface Service {
  id: string;
  name: string;
  category: string;
  description: string;
  fullDescription: string;
  price: number;
  priceText: string;
  image: string;
  rating: number;
  reviewCount: string;
  included: string[];
  optionsCount: number;
}

const CATEGORIES = [
  'Fan Installation', 
  'Furniture Assembly', 
  'Geyser Repair', 
  'IKEA Assembly', 
  'Painting & Grouting'
];

const SERVICE_CATALOG: Service[] = [
  // Fan Installation
  { id: 'fan-1', name: 'Decorative ceiling fan installation/replacement', category: 'Fan Installation', description: 'Professional installation of decorative fans.', fullDescription: 'Safe and secure installation of your decorative ceiling fan with wiring check.', price: 469, priceText: 'Starts at ₹469', image: '/images/services/decorative_fan_1784871717892.png', rating: 4.84, reviewCount: '406', included: ['Ceiling mount', 'Wiring connection'], optionsCount: 2 },
  { id: 'fan-2', name: 'Smart fan installation/replacement', category: 'Fan Installation', description: 'IoT enabled smart fan setup.', fullDescription: 'Installation and smart home integration for smart ceiling fans.', price: 298, priceText: 'Starts at ₹298', image: '/images/services/smart_fan_1784871726939.png', rating: 4.85, reviewCount: '9K', included: ['IoT setup', 'App configuration'], optionsCount: 2 },
  { id: 'fan-3', name: 'Ceiling fan installation/replacement', category: 'Fan Installation', description: 'Standard ceiling fan setup.', fullDescription: 'Standard installation or replacement of your ceiling fan.', price: 248, priceText: 'Starts at ₹248', image: '/images/services/standard_fan_1784871737023.png', rating: 4.89, reviewCount: '25K', included: ['Standard mount', 'Basic wiring'], optionsCount: 2 },
  { id: 'fan-4', name: 'Exhaust fan installation', category: 'Fan Installation', description: 'Bathroom or kitchen exhaust fan.', fullDescription: 'Proper installation of exhaust fans for improved ventilation in bathrooms or kitchens.', price: 299, priceText: 'Starts at ₹299', image: '/images/services/exhaust_fan_1784871944218.png', rating: 4.79, reviewCount: '3.2K', included: ['Wall/Window mounting', 'Wiring connection'], optionsCount: 1 },
  
  // Furniture Assembly
  { id: 'furn-1', name: 'Bed assembly', category: 'Furniture Assembly', description: 'Complete bed frame assembly.', fullDescription: 'Professional assembly of single, double, queen or king size beds.', price: 449, priceText: 'Starts at ₹449', image: '/images/services/bed_frame_1784871746623.png', rating: 4.81, reviewCount: '12K', included: ['Frame assembly', 'Mattress placement'], optionsCount: 3 },
  { id: 'furn-2', name: 'Wardrobe assembly', category: 'Furniture Assembly', description: 'Multi-door wardrobe assembly.', fullDescription: 'Safe assembly of 2-door, 3-door or sliding wardrobes.', price: 699, priceText: 'Starts at ₹699', image: '/images/services/wooden_wardrobe_1784871755810.png', rating: 4.79, reviewCount: '8K', included: ['Panel joining', 'Door alignment'], optionsCount: 4 },
  { id: 'furn-3', name: 'Office chair assembly', category: 'Furniture Assembly', description: 'Ergonomic office chair assembly.', fullDescription: 'Quick and sturdy assembly of office chairs and gaming chairs.', price: 199, priceText: 'Starts at ₹199', image: '/images/services/office_chair_1784871953372.png', rating: 4.83, reviewCount: '5K', included: ['Base assembly', 'Backrest attachment'], optionsCount: 1 },
  
  // Geyser Repair
  { id: 'geys-1', name: 'Geyser service', category: 'Geyser Repair', description: 'Standard water heater servicing.', fullDescription: 'Thorough cleaning and servicing of electric geysers.', price: 349, priceText: 'Starts at ₹349', image: '/images/services/electric_geyser_1784871766353.png', rating: 4.86, reviewCount: '18K', included: ['Descale tank', 'Heating element check'], optionsCount: 1 },
  { id: 'geys-2', name: 'Geyser installation', category: 'Geyser Repair', description: 'New water heater mounting.', fullDescription: 'Wall mounting and pipe connection for new geysers.', price: 499, priceText: 'Starts at ₹499', image: '/images/services/electric_geyser_1784871766353.png', rating: 4.88, reviewCount: '11K', included: ['Wall bracket mounting', 'Pipe connection'], optionsCount: 2 },
  
  // IKEA Assembly
  { id: 'ikea-1', name: 'IKEA PAX Wardrobe', category: 'IKEA Assembly', description: 'Specialized IKEA PAX assembly.', fullDescription: 'Professional assembly of IKEA PAX systems with custom interiors.', price: 1299, priceText: 'Starts at ₹1299', image: '/images/services/wooden_wardrobe_1784871755810.png', rating: 4.92, reviewCount: '3K', included: ['Frame assembly', 'Interior organizers'], optionsCount: 5 },
  { id: 'ikea-2', name: 'IKEA MALM Bed', category: 'IKEA Assembly', description: 'Assembly of MALM bed frame.', fullDescription: 'Professional assembly of IKEA MALM bed frames and underbed storage.', price: 649, priceText: 'Starts at ₹649', image: '/images/services/ikea_malm_bed_1784871926481.png', rating: 4.88, reviewCount: '4.5K', included: ['Frame assembly', 'Slatted bed base setup'], optionsCount: 2 },
  { id: 'ikea-3', name: 'IKEA KALLAX Shelving', category: 'IKEA Assembly', description: 'Assembly of KALLAX units.', fullDescription: 'Professional assembly of IKEA KALLAX cube shelving units of any size.', price: 349, priceText: 'Starts at ₹349', image: '/images/services/ikea_kallax_shelf_1784871935488.png', rating: 4.89, reviewCount: '6K', included: ['Unit assembly', 'Wall anchoring'], optionsCount: 4 },
  
  // Painting & Grouting
  { id: 'paint-1', name: 'Tile Grouting', category: 'Painting & Grouting', description: 'Bathroom and kitchen tile grouting.', fullDescription: 'Professional epoxy grouting for waterproof joints.', price: 899, priceText: 'Starts at ₹899', image: '/images/services/tile_grouting_1784871777461.png', rating: 4.75, reviewCount: '2K', included: ['Old grout removal', 'Epoxy application'], optionsCount: 2 },
  { id: 'paint-2', name: 'Wood Polish (PU)', category: 'Painting & Grouting', description: 'Premium PU polish for wooden furniture.', fullDescription: 'High-gloss or matte PU polish for doors and furniture.', price: 1499, priceText: 'Starts at ₹1499', image: '/images/services/wood_polish_1784871787568.png', rating: 4.80, reviewCount: '1.5K', included: ['Sanding', '3 coats of PU'], optionsCount: 3 }
];

// ─── COMPONENTS ───────────────────────────────────────────────────────────────

export default function Installations() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [activeCategory, setActiveCategory] = useState(CATEGORIES[0]);
  const [cart, setCart] = useState<Service[]>([]);
  const [selectedService, setSelectedService] = useState<Service | null>(null);

  // Filter logic
  const currentServices = useMemo(() => {
    return SERVICE_CATALOG.filter(service => service.category === activeCategory);
  }, [activeCategory]);

  const addToCart = (service: Service) => {
    setCart([...cart, service]);
    window.dispatchEvent(new CustomEvent('addNotification', {
      detail: {
        title: '🛒 Service Added to Cart',
        message: `${service.name} (₹${service.price}) added to your installation cart.`
      }
    }));
  };

  const removeFromCart = (index: number) => {
    const newCart = [...cart];
    newCart.splice(index, 1);
    setCart(newCart);
  };

  return (
    <SidebarLayout>
      <div className="w-full mx-auto py-8 px-2 lg:px-4 bg-background min-h-screen">
        
        {/* Page Header mimicking the exact layout context */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-8">
          <span className="font-semibold text-foreground">Services</span>
          <ChevronRight className="w-4 h-4" />
          <span>{activeCategory}</span>
        </div>

        <div className="flex flex-col lg:flex-row justify-between gap-10 xl:gap-14 items-start w-full">
          
          {/* LEFT: Category Navigation (Mobile: Horizontal, Desktop: Vertical) */}
          <div className="w-full lg:w-[220px] shrink-0 sticky top-24 z-10">
            <h2 className="text-xl font-black font-luxury mb-4 text-foreground hidden lg:block">Categories</h2>
            <div className="flex lg:flex-col gap-2 overflow-x-auto pb-4 lg:pb-0 scrollbar-hide">
              {CATEGORIES.map(cat => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`whitespace-nowrap text-left px-5 py-3 rounded-lg text-sm font-bold transition-all ${
                    activeCategory === cat 
                      ? 'bg-primary text-primary-foreground shadow-md' 
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* CENTER: Services List */}
          <div className="flex-1 flex flex-col min-w-0 w-full">
            <h1 className="text-3xl font-black font-luxury text-foreground mb-8">{activeCategory}</h1>
            
            <div className="flex flex-col">
              {currentServices.length > 0 ? (
                currentServices.map((service, idx) => (
                  <div key={service.id} className={`flex flex-col sm:flex-row justify-between items-start sm:items-center py-8 gap-6 ${idx !== 0 ? 'border-t border-border/40' : ''}`}>
                    
                    {/* Details Side */}
                    <div className="flex flex-col gap-1.5 flex-1 pr-4">
                      <h3 className="font-bold text-lg text-foreground leading-tight max-w-[85%]">{service.name}</h3>
                      <div className="flex items-center gap-1 text-primary text-sm font-bold mt-1">
                        <Star className="w-4 h-4 fill-primary" />
                        <span>{service.rating}</span>
                        <span className="text-muted-foreground font-medium underline decoration-dotted ml-1 cursor-pointer">({service.reviewCount} reviews)</span>
                      </div>
                      <p className="font-bold text-foreground mt-2">{service.priceText}</p>
                      
                      {/* Subtle dotted line separator for View Details */}
                      <div className="w-12 border-b-2 border-dotted border-border my-2"></div>
                      
                      <button 
                        onClick={() => setSelectedService(service)}
                        className="text-primary text-sm font-bold hover:underline self-start flex items-center gap-1"
                      >
                        View details
                      </button>
                    </div>

                    {/* Image & Add Button Side */}
                    <div className="relative shrink-0 flex flex-col items-center">
                      <div className="w-32 h-32 bg-[#F5F5F5] dark:bg-muted rounded-xl overflow-hidden shadow-sm flex items-center justify-center p-2">
                        <img 
                          src={service.image} 
                          alt={service.name} 
                          className="w-full h-full object-cover rounded-lg"
                        />
                      </div>
                      
                      {/* Absolute Add Button over the image */}
                      <button 
                        onClick={() => addToCart(service)}
                        className={`absolute -bottom-3 left-1/2 -translate-x-1/2 rounded-lg px-6 py-1.5 font-black text-xs md:text-sm shadow-md hover:shadow-lg transition-all active:scale-95 whitespace-nowrap border ${
                          cart.some(item => item.id === service.id)
                            ? 'bg-primary text-primary-foreground border-primary shadow-primary/30'
                            : 'bg-background text-primary border-border'
                        }`}
                      >
                        {cart.some(item => item.id === service.id) 
                          ? `Added (${cart.filter(i => i.id === service.id).length}) ✓` 
                          : 'Add'}
                      </button>
                      
                      {service.optionsCount > 1 && (
                        <span className="text-[10px] text-muted-foreground font-semibold mt-5">
                          {service.optionsCount} options
                        </span>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-12 text-center text-muted-foreground font-medium border border-dashed border-border/60 rounded-xl">
                  No services currently available in this category.
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: FIXIT Promise & Cart */}
          <div className="w-full lg:w-[320px] shrink-0 flex flex-col gap-6 sticky top-24 z-10">
            
            {/* Promise Box */}
            <div className="border border-border/60 bg-card rounded-2xl p-6 shadow-sm">
              <div className="flex justify-between items-start mb-6">
                <h3 className="font-luxury font-black text-lg text-foreground">FIXIT Promise</h3>
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0 border border-primary/20">
                  <ShieldCheck className="w-6 h-6" />
                </div>
              </div>
              <ul className="flex flex-col gap-4 text-sm font-medium text-foreground">
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 shrink-0" />
                  <span>Verified Professionals</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 shrink-0" />
                  <span>Hassle Free Booking</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 shrink-0" />
                  <span>Transparent Pricing</span>
                </li>
              </ul>
            </div>

            {/* Cart Box */}
            <div className="border border-border/60 bg-card rounded-2xl p-6 shadow-sm min-h-[200px] flex flex-col">
              {cart.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 opacity-60 py-6">
                  <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-1">
                    <ShoppingCart className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <p className="text-sm font-semibold text-muted-foreground">No items in your cart</p>
                </div>
              ) : (
                <div className="flex flex-col h-full">
                  <h3 className="font-black text-base border-b border-border/40 pb-3 mb-4 flex justify-between items-center">
                    Cart 
                    <span className="bg-primary text-primary-foreground text-xs px-2 py-0.5 rounded-full">{cart.length}</span>
                  </h3>
                  <div className="flex flex-col gap-4 flex-1">
                    {cart.map((item, idx) => (
                      <div key={idx} className="flex justify-between items-start gap-2">
                        <div className="flex flex-col gap-1">
                          <span className="text-sm font-bold leading-tight">{item.name}</span>
                          <span className="text-xs text-muted-foreground">{item.priceText}</span>
                        </div>
                        <button onClick={() => removeFromCart(idx)} className="text-muted-foreground hover:text-red-500 transition p-1">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  
                  <div className="mt-6 pt-4 border-t border-border/40 flex flex-col gap-3">
                    <div className="flex justify-between font-black text-sm">
                      <span>Total Estimated</span>
                      <span className="text-primary">₹{cart.reduce((sum, item) => sum + item.price, 0)}</span>
                    </div>
                    <button 
                      onClick={() => {
                        const totalLabor = cart.reduce((sum, item) => sum + item.price, 0);
                        const itemsDesc = cart.map(item => item.name).join(', ');
                        const categoryParam = cart[0]?.category.toLowerCase() || 'electrical';
                        navigate(`/client/installation-booking?category=${encodeURIComponent(categoryParam)}&labor=${totalLabor}&items=${encodeURIComponent(itemsDesc)}`);
                      }}
                      className="w-full bg-primary text-primary-foreground font-black py-3 rounded-lg shadow hover:bg-primary/90 transition active:scale-95"
                    >
                      Proceed to Book Pro Installer
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── MODALS ────────────────────────────────────────────────────────── */}

      {/* Service Detail Modal (Slide-up style) */}
      <AnimatePresence>
        {selectedService && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedService(null)}
              className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50"
            />
            <motion.div 
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 md:left-1/2 md:-translate-x-1/2 md:bottom-auto md:top-1/2 md:-translate-y-1/2 md:max-w-lg w-full bg-card border border-border shadow-2xl z-50 md:rounded-2xl rounded-t-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="relative h-48 md:h-56 w-full shrink-0 bg-muted">
                <img src={selectedService.image} alt={selectedService.name} className="w-full h-full object-cover" />
                <button 
                  onClick={() => setSelectedService(null)}
                  className="absolute top-4 right-4 p-2 bg-background/80 backdrop-blur shadow-sm rounded-full text-foreground hover:bg-background transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1">
                <h2 className="text-xl font-bold font-luxury text-foreground mb-1 leading-tight">{selectedService.name}</h2>
                <div className="flex items-center gap-1 text-primary text-sm font-bold mb-4">
                  <Star className="w-4 h-4 fill-primary" />
                  <span>{selectedService.rating}</span>
                  <span className="text-muted-foreground font-medium">({selectedService.reviewCount} reviews)</span>
                </div>
                
                <p className="text-lg font-black text-foreground mb-6 pb-4 border-b border-border/40">{selectedService.priceText}</p>

                <div className="mb-6">
                  <h4 className="font-bold text-sm text-foreground mb-2 flex items-center gap-2">
                    <Info className="w-4 h-4 text-muted-foreground" /> Service Details
                  </h4>
                  <p className="text-sm leading-relaxed text-muted-foreground">{selectedService.fullDescription}</p>
                </div>

                <div>
                  <h4 className="font-bold text-sm text-foreground mb-3">What's Included</h4>
                  <ul className="flex flex-col gap-3">
                    {selectedService.included.map((item, i) => (
                      <li key={i} className="flex items-start gap-3 text-sm text-muted-foreground">
                        <Check className="w-4 h-4 text-green-500 shrink-0 mt-0.5" /> 
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              
              <div className="p-4 border-t border-border bg-card shrink-0">
                <button 
                  onClick={() => {
                    addToCart(selectedService);
                    setSelectedService(null);
                  }}
                  className="w-full py-3.5 bg-primary text-primary-foreground font-black text-sm rounded-xl shadow-md hover:bg-primary/90 transition-colors active:scale-95"
                >
                  Add to Cart
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Mobile Floating Checkout Cart Bar */}
      <AnimatePresence>
        {cart.length > 0 && (
          <motion.div 
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-20 left-4 right-4 z-40 lg:hidden bg-primary text-primary-foreground p-4 rounded-2xl shadow-2xl border border-white/20 flex items-center justify-between"
          >
            <div className="flex flex-col">
              <span className="text-[11px] font-bold uppercase tracking-wider opacity-90">{cart.length} {cart.length === 1 ? 'Service' : 'Services'} in Cart</span>
              <span className="text-lg font-black font-luxury">₹{cart.reduce((sum, item) => sum + item.price, 0)}</span>
            </div>
            <button
              onClick={() => {
                const totalLabor = cart.reduce((sum, item) => sum + item.price, 0);
                const itemsDesc = cart.map(item => item.name).join(', ');
                const categoryParam = cart[0]?.category.toLowerCase() || 'electrical';
                navigate(`/client/installation-booking?category=${encodeURIComponent(categoryParam)}&labor=${totalLabor}&items=${encodeURIComponent(itemsDesc)}`);
              }}
              className="bg-white text-black font-black px-5 py-2.5 rounded-xl text-sm shadow-md hover:bg-white/90 transition-all active:scale-95 flex items-center gap-1.5"
            >
              <span>Book Installer</span>
              <ChevronRight className="w-4 h-4 text-black" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

    </SidebarLayout>
  );
}
