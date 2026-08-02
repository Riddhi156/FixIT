import { useState } from 'react';

const TARGET_LOCATION = 'Rajpura, Punjab';

/**
 * Resolves the application location directly to Rajpura, Punjab without relying on
 * emulator GPS defaults (which often default to US locations like San Jose or Mountain View).
 */
export async function getLiveLocation(): Promise<string> {
  localStorage.setItem('fixit_live_location_cache', TARGET_LOCATION);
  return TARGET_LOCATION;
}

/**
 * React Hook for obtaining real-time application location in UI components
 */
export function useLiveLocation() {
  // Always override any old cached emulator GPS locations (e.g., San Jose, CA or Bangalore) with Rajpura, Punjab
  localStorage.setItem('fixit_live_location_cache', TARGET_LOCATION);
  const [location, setLocation] = useState<string>(TARGET_LOCATION);
  const [loading] = useState<boolean>(false);

  return { 
    location, 
    loading, 
    refreshLocation: async () => {
      setLocation(TARGET_LOCATION);
      return TARGET_LOCATION;
    } 
  };
}
