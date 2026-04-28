/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import BookingCalendar from './BookingCalendar';
import { collection, addDoc, query, where, getDocs, writeBatch, doc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Consultation } from '../types';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import { CheckCircle2, User, Phone, Instagram, MapPin, Calendar as CalendarIcon, ArrowRight, Loader2, Clock, ChevronLeft, TrendingUp, MessageCircle, Mail, Globe, Facebook } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toZonedTime } from 'date-fns-tz';
import { CALIFORNIA_TIMEZONE } from '../types';

export default function LandingPage() {
  const [step, setStep] = useState(1);
  const [selectedSlot, setSelectedSlot] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  
  const [phoneCountry, setPhoneCountry] = useState('+1');
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    whatsapp: '',
    instagram: '',
    birthDate: '',
    city: '',
    state: '',
    country: 'USA'
  });

  const formatPhone = (value: string, country: string) => {
    const digits = value.replace(/\D/g, '');
    if (country === '+55') {
      // Brazil: (00) 00000-0000
      if (digits.length <= 2) return digits;
      if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
      if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
      return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
    } else {
      // USA: (000) 000-0000
      if (digits.length <= 3) return digits;
      if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
      return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (name === 'whatsapp') {
      setFormData(prev => ({ ...prev, whatsapp: formatPhone(value, phoneCountry) }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const cleanPhone = (phone: string) => phone.replace(/\D/g, '');

  const getWhatsAppUrl = (target: 'pati' | 'client') => {
    if (!selectedSlot) return '';
    const formattedDate = format(selectedSlot, 'dd/MM/yyyy');
    const formattedTimeLocal = format(selectedSlot, 'HH:mm');
    
    // CA Time for reference
    const slotInCa = toZonedTime(selectedSlot, CALIFORNIA_TIMEZONE);
    const formattedTimeCa = format(slotInCa, 'HH:mm');
    
    let message = '';
    let number = '';

    if (target === 'pati') {
      number = '18038889018';
      message = encodeURIComponent(
        `Olá Pati! Acabei de agendar minha Consultoria Gratuita pelo site.\n\n` +
        `✅ *Dados do Agendamento:*\n` +
        `👤 *Nome:* ${formData.fullName}\n` +
        `📧 *Email:* ${formData.email}\n` +
        `📅 *Data:* ${formattedDate}\n` +
        `⏰ *Hora Local:* ${formattedTimeLocal}\n` +
        `⏰ *Hora Califórnia:* ${formattedTimeCa}\n` +
        `📍 *Local:* ${formData.city}/${formData.state}, ${formData.country}\n` +
        `📸 *Instagram:* ${formData.instagram}\n\n` +
        `Aguardo nosso encontro!`
      );
    } else {
      // number format: countryCode + phoneNumber
      const clientNumber = cleanPhone(phoneCountry) + cleanPhone(formData.whatsapp);
      number = clientNumber;
      message = encodeURIComponent(
        `Olá! Aqui está a confirmação da sua Consultoria com a Pati (Easy Byz).\n\n` +
        `✅ *Seu Agendamento:*\n` +
        `📅 *Data:* ${formattedDate}\n` +
        `⏰ *Hora Local:* ${formattedTimeLocal} (Correspondente às ${formattedTimeCa} na Califórnia)\n\n` +
        `Pati já foi notificada e aguarda você no horário marcado!`
      );
    }
    
    return `https://wa.me/${number}?text=${message}`;
  };

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) return;

    setLoading(true);
    try {
      // Final security check: verify if the slot was taken while filling the form
      const q = query(
        collection(db, 'busy_slots'), 
        where('scheduledAt', '==', selectedSlot.toISOString())
      );
      const snapshot = await getDocs(q);
      
      if (!snapshot.empty) {
        alert('Este horário acabou de ser preenchido por outra pessoa. Por favor, escolha outro horário.');
        setStep(1);
        setSelectedSlot(null);
        return;
      }

      const fullPhone = `${phoneCountry} ${formData.whatsapp}`;
      const consultationId = doc(collection(db, 'consultations')).id;
      const consultation: Consultation = {
        ...formData,
        whatsapp: fullPhone,
        scheduledAt: selectedSlot.toISOString(),
        duration: 30,
        clientTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        createdAt: new Date().toISOString()
      };

      const batch = writeBatch(db);
      
      // Add consultation
      const consRef = doc(db, 'consultations', consultationId);
      batch.set(consRef, consultation);

      // Add busy slot - Use ISO string as ID to prevent duplicates and ensure easy lookup
      const slotId = selectedSlot.toISOString();
      const slotRef = doc(db, 'busy_slots', slotId);
      batch.set(slotRef, { 
        scheduledAt: slotId,
        consultationId: consultationId 
      });

      await batch.commit();
      setSuccess(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes('permission-denied') || message.includes('insufficient permissions')) {
        alert('Erro de permissão no banco de dados. Por favor, tente novamente ou contate a Pati.');
      } else {
        alert('Ocorreu um erro ao agendar: ' + message);
      }
      handleFirestoreError(error, OperationType.WRITE, 'consultations/batch');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6 bg-gradient-to-br from-[#001B3D] to-[#002f6c] relative overflow-hidden">
        {/* Background decorations */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#B01E5B]/10 rounded-full blur-[100px] -mr-48 -mt-48"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-blue-500/10 rounded-full blur-[100px] -ml-48 -mb-48"></div>

        <motion.div 
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="max-w-md w-full bg-white rounded-[40px] shadow-2xl p-10 lg:p-12 text-center relative z-10"
        >
          <div className="w-20 h-20 lg:w-24 lg:h-24 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-8 shadow-xl shadow-green-100">
            <CheckCircle2 className="w-10 h-10 lg:w-12 lg:h-12 text-white" />
          </div>
          
          <h2 className="text-3xl lg:text-4xl font-black text-[#001B3D] mb-4">Agendamento Realizado!</h2>
          
          <div className="bg-gray-50 rounded-2xl p-6 mb-8 border border-gray-100">
            <p className="text-gray-500 font-medium mb-2 uppercase text-xs tracking-widest">Seu horário reservado:</p>
            <p className="text-xl lg:text-2xl font-black text-[#B01E5B]">
              {selectedSlot && format(selectedSlot, 'dd/MM/yyyy')} 
              <span className="mx-2 text-gray-300 font-light">às</span> 
              {selectedSlot && format(selectedSlot, 'HH:mm')}
            </p>
          </div>

          <p className="text-gray-600 mb-6 leading-relaxed mb-10">
            Para concluir a sua inscrição e receber o link da nossa reunião **clique AGORA no botão abaixo**
          </p>
          
          <div className="space-y-4">
            <button 
              onClick={() => window.open(getWhatsAppUrl('pati'), '_blank')}
              className="w-full bg-[#25D366] text-white py-5 rounded-2xl font-black text-lg flex items-center justify-center gap-3 hover:scale-[1.02] transition-all shadow-xl shadow-green-100 uppercase tracking-tight"
            >
              <MessageCircle className="w-6 h-6 fill-current" />
              Confirmar no WhatsApp
            </button>
            
            <button 
              onClick={() => window.location.reload()}
              className="w-full text-gray-400 font-bold py-3 hover:text-[#001B3D] transition-colors"
            >
              Voltar ao Início
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white font-sans overflow-x-hidden">
      {/* Hero Section */}
      <section className="relative min-h-[90vh] flex items-center py-20 lg:py-0 overflow-hidden">
        <div className="absolute top-0 right-0 w-full lg:w-[60%] h-1/2 lg:h-full z-0">
          <img 
            src="https://i.ibb.co/qMShfHp9/patitour-2026-04-27-T171510-876.png" 
            alt="Consultora Patrícia" 
            className="w-full h-full object-cover object-center lg:object-right"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white via-white/40 lg:via-white/5 to-transparent"></div>
          <div className="absolute inset-0 bg-gradient-to-t from-white lg:from-transparent to-transparent lg:hidden"></div>
        </div>

        <div className="container mx-auto px-6 relative z-10">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, x: -50 }}
              transition={{ duration: 0.8 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
            >
              <h1 className="text-5xl lg:text-7xl font-black text-[#001B3D] leading-[0.95] tracking-tighter mb-8">
                Chega de se perder nos pedidos e <span className="text-[#B01E5B]">agendamentos.</span>
              </h1>
              <p className="text-xl lg:text-3xl font-medium text-[#B01E5B] mb-12">
                Vamos organizar sua rotina?
              </p>
              
              <div className="inline-block bg-[#B01E5B] p-8 rounded-[40px] shadow-2xl text-white mb-12 relative overflow-hidden group">
                 <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-150"></div>
                 <h2 className="text-4xl lg:text-5xl font-black mb-4 leading-none">Consultoria <br/> Gratuita</h2>
                 <p className="text-yellow-400 font-bold text-lg uppercase tracking-wider">
                   Profissionalize seu atendimento agora!
                 </p>
              </div>

              <div className="bg-[#001B3D] p-8 rounded-3xl text-white max-w-xl shadow-2xl">
                <p className="text-lg leading-relaxed">
                  Quero ajudar profissionais da <strong className="text-yellow-400">Beleza e Estética</strong> (Cabelo, Make, Depilação) e da <strong className="text-yellow-400">Alimentação</strong> (Doces, Marmitas, Salgados) a recuperarem o seu tempo.
                </p>
              </div>
              
              <div className="mt-12">
                <a href="#booking" className="inline-flex items-center gap-4 bg-[#B01E5B] text-white px-10 py-5 rounded-full font-black text-xl hover:bg-[#001B3D] transition-all transform hover:scale-105 shadow-xl">
                  AGENDAR AGORA <ArrowRight className="w-6 h-6" />
                </a>
              </div>
            </motion.div>
          </div>
        </div>
      </section>
      
      {/* About Section */}
      <section className="py-24 bg-white relative overflow-hidden">
        <div className="absolute top-0 left-0 w-64 h-64 bg-[#B01E5B]/5 rounded-full -ml-32 -mt-32 blur-3xl"></div>
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-[#001B3D]/5 rounded-full -mr-48 -mb-48 blur-3xl"></div>
        
        <div className="container mx-auto px-6 relative z-10">
          <div className="max-w-5xl mx-auto flex flex-col lg:flex-row items-start gap-12 lg:gap-20">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="lg:w-2/5"
            >
               <span className="text-[#B01E5B] font-black uppercase tracking-[0.3em] text-sm mb-6 block">Expertise e Compromisso</span>
               <h2 className="text-4xl lg:text-5xl font-black text-[#001B3D] leading-[1.1] tracking-tight">
                 Tecnologia feita de <span className="text-[#B01E5B]">empreendedor</span> para empreendedor
               </h2>
            </motion.div>
            
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              viewport={{ once: true }}
              className="lg:w-3/5 space-y-8"
            >
              <div className="relative">
                <div className="absolute left-[-20px] top-0 bottom-0 w-1 bg-[#B01E5B]/20 rounded-full hidden lg:block"></div>
                <p className="text-xl lg:text-2xl text-gray-700 leading-relaxed font-medium italic">
                  "Sou a Pati, e através da <span className="font-bold text-[#B01E5B]">Easy Byz</span>, minha meta é simplificar a gestão do seu negócio."
                </p>
              </div>
              
              <p className="text-lg text-gray-600 leading-relaxed">
                Sei que o dia a dia de quem empreende é desafiador, e é por isso que desenvolvemos ferramentas sob medida para brasileiros que buscam profissionalismo sem complicação.
              </p>
              
              <div className="bg-gray-50 p-8 rounded-[32px] border border-gray-100 shadow-sm">
                <p className="text-lg text-gray-700 leading-relaxed font-medium">
                  Especialista em criar sistemas que trabalham por você, estou aqui para oferecer soluções inteligentes que automatizam sua rotina e valorizam sua marca. 
                  <span className="block mt-4 text-[#001B3D] font-black uppercase tracking-wider text-sm">
                    Reserve sua consultoria gratuita e descubra como podemos economizar seus recursos mais preciosos: tempo e dinheiro.
                  </span>
                </p>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Booking Section */}
      <section id="booking" className="py-32 bg-[#F8F9FA]">
        <div className="container mx-auto px-6">
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-16">
              <span className="text-[#B01E5B] font-black uppercase tracking-[0.3em] text-sm mb-4 block">Inicie sua Transformação</span>
              <h2 className="text-4xl lg:text-6xl font-black text-[#001B3D] tracking-tight">Escolha o melhor horário</h2>
            </div>

            <div className="bg-white rounded-[40px] shadow-2xl overflow-hidden border border-gray-100 grid lg:grid-cols-5 min-h-[600px]">
              {/* Stepper Sidebar */}
              <div className="lg:col-span-1 bg-[#001B3D] p-10 text-white flex flex-col justify-between border-r border-white/5">
                <div className="space-y-12">
                  <div className={cn("transition-all duration-300", step === 1 ? "opacity-100" : "opacity-30")}>
                    <div className="flex items-center gap-4 mb-2">
                      <div className="w-8 h-8 rounded-full bg-[#B01E5B] flex items-center justify-center font-bold text-xs">1</div>
                      <span className="font-bold text-xs uppercase tracking-widest">Data</span>
                    </div>
                    <p className="text-sm font-medium">Selecione o melhor dia e hora.</p>
                  </div>
                  <div className={cn("transition-all duration-300", step === 2 ? "opacity-100" : "opacity-30")}>
                    <div className="flex items-center gap-4 mb-2">
                      <div className="w-8 h-8 rounded-full bg-[#B01E5B] flex items-center justify-center font-bold text-xs">2</div>
                      <span className="font-bold text-xs uppercase tracking-widest">Dados</span>
                    </div>
                    <p className="text-sm font-medium">Preencha suas informações.</p>
                  </div>
                </div>
                <div className="bg-white/5 p-4 rounded-2xl border border-white/10">
                   <p className="text-[10px] text-white/50 uppercase font-black mb-1">Duração Média</p>
                   <p className="text-lg font-black tracking-tight">15 a 30 minutos</p>
                </div>
              </div>

              {/* Main Content Area */}
              <div className="lg:col-span-4 p-8 lg:p-16 relative">
                 <AnimatePresence mode="wait">
                    {step === 1 ? (
                      <motion.div 
                        key="step1"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        className="space-y-8"
                      >
                        <BookingCalendar 
                          onSelectSlot={(date) => {
                            setSelectedSlot(date);
                            setStep(2);
                          }} 
                        />
                      </motion.div>
                    ) : (
                      <motion.div 
                        key="step2"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                      >
                        <button 
                          onClick={() => setStep(1)}
                          className="text-[#001B3D] font-bold text-sm flex items-center gap-2 mb-8 hover:underline"
                        >
                          <ChevronLeft className="w-4 h-4" /> Alterar data ({selectedSlot && format(selectedSlot, 'dd/MM HH:mm')} Local)
                        </button>
                        
                        <h3 className="text-2xl font-bold text-[#001B3D] mb-8">Por favor, preencha seus dados para confirmarmos:</h3>
                        
                        <form onSubmit={handleBooking} className="grid md:grid-cols-2 gap-6">
                           <div className="space-y-2">
                              <label className="text-xs font-bold text-gray-400 uppercase ml-1">Nome Completo</label>
                              <div className="relative">
                                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-300" />
                                <input required name="fullName" value={formData.fullName} onChange={handleInputChange} placeholder="Seu nome" className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-[#B01E5B] focus:bg-white rounded-2xl transition-all outline-none font-medium" />
                              </div>
                           </div>

                           <div className="space-y-2">
                              <label className="text-xs font-bold text-gray-400 uppercase ml-1">WhatsApp</label>
                              <div className="flex gap-2">
                                <select 
                                  value={phoneCountry} 
                                  onChange={(e) => {
                                    setPhoneCountry(e.target.value);
                                    setFormData(prev => ({ ...prev, whatsapp: '' }));
                                  }}
                                  className="bg-gray-50 border-2 border-transparent focus:border-[#B01E5B] rounded-2xl px-4 py-4 font-bold text-[#001B3D] outline-none transition-all cursor-pointer"
                                >
                                  <option value="+1">🇺🇸 +1</option>
                                  <option value="+55">🇧🇷 +55</option>
                                </select>
                                <div className="relative flex-1">
                                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-300" />
                                  <input 
                                    required 
                                    name="whatsapp" 
                                    value={formData.whatsapp} 
                                    onChange={handleInputChange} 
                                    placeholder={phoneCountry === '+55' ? '(11) 99999-9999' : '(000) 000-0000'} 
                                    className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-[#B01E5B] focus:bg-white rounded-2xl transition-all outline-none font-medium" 
                                  />
                                </div>
                              </div>
                           </div>

                           <div className="space-y-2">
                              <label className="text-xs font-bold text-gray-400 uppercase ml-1">Email</label>
                              <div className="relative">
                                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-300" />
                                <input required type="email" name="email" value={formData.email} onChange={handleInputChange} placeholder="seu@email.com" className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-[#B01E5B] focus:bg-white rounded-2xl transition-all outline-none font-medium" />
                              </div>
                           </div>

                           <div className="space-y-2">
                              <label className="text-xs font-bold text-gray-400 uppercase ml-1">Instagram (@)</label>
                              <div className="relative">
                                <Instagram className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-300" />
                                <input required name="instagram" value={formData.instagram} onChange={handleInputChange} placeholder="@seuusuario" className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-[#B01E5B] focus:bg-white rounded-2xl transition-all outline-none font-medium" />
                              </div>
                           </div>

                           <div className="space-y-2">
                              <label className="text-xs font-bold text-gray-400 uppercase ml-1">Data de Nascimento</label>
                              <div className="relative">
                                <CalendarIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-300" />
                                <input required type="date" name="birthDate" value={formData.birthDate} onChange={handleInputChange} className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-[#B01E5B] focus:bg-white rounded-2xl transition-all outline-none font-medium" />
                              </div>
                           </div>

                           <div className="space-y-2">
                              <label className="text-xs font-bold text-gray-400 uppercase ml-1">Cidade</label>
                              <div className="relative">
                                <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-300" />
                                <input required name="city" value={formData.city} onChange={handleInputChange} placeholder="Cidade" className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-[#B01E5B] focus:bg-white rounded-2xl transition-all outline-none font-medium" />
                              </div>
                           </div>

                           <div className="space-y-2">
                              <label className="text-xs font-bold text-gray-400 uppercase ml-1">Estado / País</label>
                              <div className="grid grid-cols-2 gap-2">
                                <input required name="state" value={formData.state} onChange={handleInputChange} placeholder="Estado (Ex: FL)" className="w-full px-4 py-4 bg-gray-50 border-2 border-transparent focus:border-[#B01E5B] focus:bg-white rounded-2xl transition-all outline-none font-medium text-center" />
                                <input required name="country" value={formData.country} onChange={handleInputChange} placeholder="País" className="w-full px-4 py-4 bg-gray-50 border-2 border-transparent focus:border-[#B01E5B] focus:bg-white rounded-2xl transition-all outline-none font-medium text-center" />
                              </div>
                           </div>

                           <div className="md:col-span-2 pt-8">
                              <button 
                                type="submit"
                                disabled={loading}
                                className="w-full bg-[#B01E5B] text-white py-6 rounded-3xl font-black text-xl hover:bg-[#001B3D] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-xl flex items-center justify-center gap-3"
                              >
                                {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : "FINALIZAR AGENDAMENTO"}
                              </button>
                              <p className="text-center text-xs text-gray-400 mt-4 font-medium uppercase tracking-widest">
                                Ambiente seguro & 100% gratuito
                              </p>
                           </div>
                        </form>
                      </motion.div>
                    )}
                 </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits Footer */}
      <footer className="bg-[#001B3D] py-20 text-white">
        <div className="container mx-auto px-6 text-center">
          <div className="grid md:grid-cols-3 gap-12 mb-20">
             <div className="space-y-4 px-4">
                <div className="w-16 h-16 bg-white/10 rounded-3xl flex items-center justify-center mx-auto mb-6">
                  <CheckCircle2 className="w-8 h-8 text-yellow-400" />
                </div>
                <h4 className="text-xl font-bold">Diagnóstico Preciso</h4>
                <p className="text-white/60">Analisaremos juntos os gargalos que estão travando o seu crescimento.</p>
             </div>
             <div className="space-y-4 px-4 border-white/10 md:border-x">
                <div className="w-16 h-16 bg-white/10 rounded-3xl flex items-center justify-center mx-auto mb-6">
                  <Clock className="w-8 h-8 text-yellow-400" />
                </div>
                <h4 className="text-xl font-bold">Gestão de Tempo</h4>
                <p className="text-white/60">Aprenda técnicas práticas para nunca mais se perder nos seus agendamentos.</p>
             </div>
             <div className="space-y-4 px-4">
                <div className="w-16 h-16 bg-white/10 rounded-3xl flex items-center justify-center mx-auto mb-6">
                  <TrendingUp className="w-8 h-8 text-yellow-400" />
                </div>
                <h4 className="text-xl font-bold">Escala de Lucro</h4>
                <p className="text-white/60">Profissionalize seu atendimento e veja o seu faturamento aumentar.</p>
             </div>
          </div>
          
          <div className="pt-12 border-t border-white/5 flex flex-col items-center gap-12">
            <div className="flex gap-8">
              <a 
                href="https://easybyzcreator.com/" 
                target="_blank" 
                rel="noreferrer"
                className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center hover:bg-[#B01E5B] transition-all hover:scale-110 border border-white/10"
              >
                <Globe className="w-5 h-5 text-white" />
              </a>
              <a 
                href="https://www.instagram.com/apps.easybyzcreator/" 
                target="_blank" 
                rel="noreferrer"
                className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center hover:bg-[#B01E5B] transition-all hover:scale-110 border border-white/10"
              >
                <Instagram className="w-5 h-5 text-white" />
              </a>
              <a 
                href="https://www.facebook.com/apps.easybyzcreator" 
                target="_blank" 
                rel="noreferrer"
                className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center hover:bg-[#B01E5B] transition-all hover:scale-110 border border-white/10"
              >
                <Facebook className="w-5 h-5 text-white" />
              </a>
            </div>

            <div className="flex flex-col items-center gap-4 text-white/50 text-sm">
              <span>Desenvolvido por:</span>
              <img 
                src="https://i.ibb.co/8nqqdJXt/patitour-2026-04-11-T125246-010.png" 
                alt="Logo Desenvolvedor" 
                className="h-28 w-auto opacity-80 hover:opacity-100 transition-opacity"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Button */}
      <a 
        href="https://wa.me/18038889018?text=Olá%20Pati!%20Vi%20seu%20site%20e%20gostaria%20muito%20de%20agendar%20a%20consultoria%20gratuita%2C%20mas%20ainda%20tenho%20algumas%20dúvidas.%20Você%20pode%20me%20ajudar%3F"
        target="_blank"
        rel="noreferrer"
        className="fixed bottom-8 right-8 z-[100] bg-[#25D366] text-white p-4 rounded-full shadow-2xl shadow-[#25D366]/40 hover:scale-110 active:scale-95 transition-all group"
        id="whatsapp-floating-btn"
      >
        <div className="absolute right-full mr-4 top-1/2 -translate-y-1/2 bg-white text-[#001B3D] px-4 py-2 rounded-xl text-sm font-bold shadow-xl opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none border border-gray-100 italic">
          Falar com a Pati 💬
        </div>
        <MessageCircle className="w-9 h-9 fill-current" />
      </a>
    </div>
  );
}
