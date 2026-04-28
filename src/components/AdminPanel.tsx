/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot, updateDoc, doc, deleteDoc, where, getDocs, writeBatch } from 'firebase/firestore';
import { db, auth, signInWithGoogle } from '../lib/firebase';
import { Consultation, ADMIN_EMAIL, CALIFORNIA_TIMEZONE } from '../types';
import { format, isToday, isPast, isFuture, startOfDay, endOfDay } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';
import { onAuthStateChanged, User } from 'firebase/auth';
import { LogIn, Calendar, User as UserIcon, Instagram, Clock, MapPin, Trash2, LogOut, MessageCircle, Filter } from 'lucide-react';

type FilterType = 'all' | 'today' | 'upcoming' | 'past';

export default function AdminPanel() {
  const [user, setUser] = useState<User | null>(null);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (e: any) {
      console.error(e);
      if (e.code === 'auth/popup-blocked') {
        setAuthError('O seu navegador bloqueou o pop-up de login. Por favor, ative os pop-ups para este site.');
      } else if (e.code === 'auth/operation-not-allowed') {
        setAuthError('O login com Google não está habilitado no Firebase. Verifique as configurações.');
      } else if (e.code === 'auth/unauthorized-domain') {
        setAuthError('Este domínio não está autorizado no Firebase. Adicione "consultoriagratuitaeasybyzcreator-p.vercel.app" nos domínios autorizados.');
      } else {
        setAuthError('Erro ao fazer login: ' + (e.message || 'Erro desconhecido'));
      }
    }
  };

  useEffect(() => {
    if (user?.email === ADMIN_EMAIL) {
      const q = query(collection(db, 'consultations'), orderBy('scheduledAt', 'asc'));
      const unsub = onSnapshot(q, (snapshot) => {
        const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Consultation));
        setConsultations(docs);
      });
      return () => unsub();
    }
  }, [user]);

  const handleDelete = async (consultationId: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este agendamento?')) return;
    
    try {
      const batch = writeBatch(db);
      
      // 1. Prepare consultation deletion
      const consRef = doc(db, 'consultations', consultationId);
      batch.delete(consRef);
      
      // 2. Find and prepare associated busy_slots deletion
      const q = query(collection(db, 'busy_slots'), where('consultationId', '==', consultationId));
      const snapshot = await getDocs(q);
      
      snapshot.forEach((d) => {
        batch.delete(doc(db, 'busy_slots', d.id));
      });
      
      // 3. Commit all deletions at once
      await batch.commit();
      console.log('Agendamento excluído com sucesso');
    } catch (e: any) {
      console.error('Erro ao excluir agendamento:', e);
      alert('Erro ao excluir agendamento: ' + (e.message || 'Erro desconhecido'));
    }
  };

  if (loading) return <div className="flex items-center justify-center min-h-screen">Carregando...</div>;

  const filteredConsultations = consultations.filter(c => {
    const appointmentDate = new Date(c.scheduledAt);
    const appointmentDateCa = toZonedTime(appointmentDate, CALIFORNIA_TIMEZONE);
    const nowCa = toZonedTime(new Date(), CALIFORNIA_TIMEZONE);
    
    if (activeFilter === 'today') {
      return format(appointmentDateCa, 'yyyy-MM-dd') === format(nowCa, 'yyyy-MM-dd');
    }
    if (activeFilter === 'upcoming') {
      return isFuture(appointmentDate);
    }
    if (activeFilter === 'past') {
      return isPast(appointmentDate) && !isToday(appointmentDateCa);
    }
    return true;
  });

  if (!user || user.email !== ADMIN_EMAIL) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-10 text-center border border-gray-100">
          <div className="w-20 h-20 bg-[#001B3D] rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-xl">
            <LogIn className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-[#001B3D] mb-4">Painel de Controle</h1>
          <p className="text-gray-600 mb-8 leading-relaxed">
            Área restrita para administração. Por favor, faça login com sua conta autorizada para gerenciar os agendamentos.
          </p>
          {authError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl text-red-600 text-sm font-medium">
              {authError}
            </div>
          )}
          <button 
            onClick={handleLogin}
            className="w-full bg-[#001B3D] text-white py-4 px-8 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-[#00285a] transition-all transform hover:scale-[1.02] shadow-lg"
          >
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5 bg-white rounded-full p-0.5" alt="Google" />
            Entrar com Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] p-6 lg:p-12">
      <header className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between mb-12 gap-6">
        <div>
          <h1 className="text-4xl font-extrabold text-[#001B3D] tracking-tight">Meus Agendamentos</h1>
          <p className="text-gray-500 mt-2 flex items-center gap-2">
            <Clock className="w-4 h-4" /> Todos os horários exibidos em <strong>Fuso da Califórnia (LA)</strong>
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-white p-2 px-4 rounded-full border border-gray-200 shadow-sm flex items-center gap-3">
             <div className="w-8 h-8 rounded-full bg-magenta-100 flex items-center justify-center">
               <span className="text-[#B01E5B] font-bold">{user.email?.charAt(0).toUpperCase()}</span>
             </div>
             <span className="text-sm font-medium text-gray-700 hidden sm:inline">{user.email}</span>
          </div>
          <button 
            onClick={() => auth.signOut()}
            className="p-3 text-red-500 hover:bg-red-50 rounded-full transition-colors"
            title="Sair"
          >
            <LogOut className="w-6 h-6" />
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto">
        <div className="flex flex-wrap items-center gap-3 mb-8 bg-white p-2 rounded-3xl border border-gray-100 shadow-sm w-fit">
          <div className="px-4 py-2 text-gray-400 border-r border-gray-100 mr-2 flex items-center gap-2">
            <Filter className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-wider">Filtros</span>
          </div>
          {[
            { id: 'all', label: 'Tudo' },
            { id: 'today', label: 'Hoje' },
            { id: 'upcoming', label: 'Próximos' },
            { id: 'past', label: 'Vencidos' }
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setActiveFilter(f.id as FilterType)}
              className={`px-6 py-2.5 rounded-2xl text-sm font-bold transition-all ${
                activeFilter === f.id 
                  ? 'bg-[#001B3D] text-white shadow-md' 
                  : 'text-gray-500 hover:bg-gray-50'
              }`}
            >
              {f.label}
              {activeFilter === f.id && (
                <span className="ml-2 bg-white/20 px-2 py-0.5 rounded-full text-[10px]">
                  {filteredConsultations.length}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredConsultations.length > 0 ? (
            filteredConsultations.map((c) => {
              // Show in California time as requested
              const caTime = toZonedTime(new Date(c.scheduledAt), CALIFORNIA_TIMEZONE);
              
              return (
                <div key={c.id} className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-xl transition-all duration-300 group">
                  <div className="bg-[#001B3D] p-6 text-white flex justify-between items-start">
                    <div>
                      <p className="text-magenta-200 text-xs font-bold uppercase tracking-widest mb-1">
                        Agendado para:
                      </p>
                      <h3 className="text-2xl font-bold leading-tight">
                        {format(caTime, 'HH:mm')}
                      </h3>
                      <p className="text-white/80 text-sm font-medium">
                        {format(caTime, 'dd/MM/yyyy')}
                      </p>
                    </div>
                    <button 
                      onClick={() => c.id && handleDelete(c.id)}
                      className="p-2 text-white/20 hover:text-red-400 hover:bg-white/10 rounded-xl transition-all"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                  
                  <div className="p-6 space-y-5">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-gray-50 rounded-2xl flex items-center justify-center shrink-0 border border-gray-100">
                        <UserIcon className="w-6 h-6 text-[#001B3D]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-gray-400 font-bold uppercase tracking-tighter">Cliente</p>
                        <p className="font-bold text-gray-800 truncate">{c.fullName}</p>
                        <p className="text-xs text-gray-500 truncate">{c.email}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs text-gray-400 font-bold uppercase tracking-tighter">WhatsApp</p>
                        <a href={`https://wa.me/${c.whatsapp.replace(/\D/g,'')}`} target="_blank" rel="noreferrer" className="font-semibold text-[#B01E5B] hover:underline flex items-center gap-1">
                          {c.whatsapp}
                        </a>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400 font-bold uppercase tracking-tighter">Instagram</p>
                        <a href={`https://instagram.com/${c.instagram.replace('@','')}`} target="_blank" rel="noreferrer" className="font-semibold text-[#001B3D] hover:underline">
                          @{c.instagram.replace('@','')}
                        </a>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-gray-50 space-y-4">
                      <div className="flex items-start gap-4">
                        <MapPin className="w-5 h-5 text-gray-400 shrink-0 mt-1" />
                        <div>
                          <p className="text-xs text-gray-400 font-bold uppercase tracking-tighter">Localização</p>
                          <p className="text-sm text-gray-600">
                            {c.city}, {c.state} - {c.country}
                          </p>
                        </div>
                      </div>
                      
                      <button 
                        onClick={() => {
                          const message = encodeURIComponent(`Olá ${c.fullName}! Aqui é a Pati da Easy Byz. Recebi seu agendamento para o dia ${format(new Date(c.scheduledAt), 'dd/MM/yyyy')} às ${format(new Date(c.scheduledAt), 'HH:mm')}. Te vejo em breve!`);
                          window.open(`https://wa.me/${c.whatsapp.replace(/\D/g, '')}?text=${message}`, '_blank');
                        }}
                        className="w-full bg-[#25D366] text-white py-4 rounded-2xl font-black text-sm flex items-center justify-center gap-3 hover:scale-[1.02] transition-all shadow-lg shadow-green-100 uppercase tracking-tighter"
                      >
                        <MessageCircle className="w-5 h-5 fill-current" />
                        Enviar Confirmação (WhatsApp)
                      </button>
                    </div>

                    <div className="mt-2 text-[10px] text-gray-300 flex items-center justify-between italic">
                      <span>Fuso Cliente: {c.clientTimezone}</span>
                      <span>Criado: {format(new Date(c.createdAt), 'dd/MM HH:mm')}</span>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="col-span-full py-32 text-center">
               <Calendar className="w-20 h-20 text-gray-200 mx-auto mb-6" />
               <h3 className="text-2xl font-bold text-gray-400">Nenhum agendamento encontrado</h3>
               <p className="text-gray-400 mt-2">Novos agendamentos aparecerão aqui automaticamente.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
