/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import LandingPage from './components/LandingPage';
import AdminPanel from './components/AdminPanel';

export default function App() {
  const [isAdmin, setIsAdmin] = useState(false);

  // Simple route handling without a heavy library
  useEffect(() => {
    const handleHashChange = () => {
      setIsAdmin(window.location.hash === '#admin-portal');
    };
    
    window.addEventListener('hashchange', handleHashChange);
    handleHashChange(); // Initial check
    
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  return (
    <div className="min-h-screen">
      {isAdmin ? <AdminPanel /> : <LandingPage />}
      
      {/* Hidden link for admin access in footer or just via URL #admin-portal */}
      {!isAdmin && (
        <div className="fixed bottom-4 right-4 opacity-0 hover:opacity-10 transition-opacity">
          <a href="#admin-portal" className="text-[10px] text-gray-400">Admin</a>
        </div>
      )}
    </div>
  );
}
