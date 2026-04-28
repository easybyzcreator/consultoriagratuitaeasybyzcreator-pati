/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  format, 
  addDays, 
  startOfToday, 
  isBefore, 
  isSameDay, 
  setHours, 
  setMinutes, 
  addMinutes, 
  isWeekend,
  startOfMinute,
  startOfDay,
  endOfDay
} from 'date-fns';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import { CALIFORNIA_TIMEZONE, START_HOUR, START_MINUTE, END_HOUR, END_MINUTE, SLOT_DURATION } from '../types';
import { cn } from '../lib/utils';
import { ChevronLeft, ChevronRight, Clock, Loader2 } from 'lucide-react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';

interface BookingCalendarProps {
  onSelectSlot: (date: Date) => void;
}

export default function BookingCalendar({ onSelectSlot }: BookingCalendarProps) {
  const [selectedDate, setSelectedDate] = useState<Date>(startOfToday());
  const [availableSlots, setAvailableSlots] = useState<Date[]>([]);
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeSlot, setActiveSlot] = useState<Date | null>(null);

  // Fetch booked slots for the selected day (expand range to 48h to avoid timezone edge cases)
  useEffect(() => {
    const fetchBookedSlots = async () => {
      setLoading(true);
      try {
        const start = addDays(startOfDay(selectedDate), -1);
        const end = addDays(endOfDay(selectedDate), 1);
        
        const q = query(
          collection(db, 'busy_slots'),
          where('scheduledAt', '>=', start.toISOString()),
          where('scheduledAt', '<=', end.toISOString())
        );
        
        const querySnapshot = await getDocs(q);
        const booked = new Set(querySnapshot.docs.map(doc => doc.data().scheduledAt));
        setBookedSlots(Array.from(booked));
      } catch (error) {
        console.error('Error fetching booked slots:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchBookedSlots();
  }, [selectedDate]);

  // Generate slots for the selected date in California time
  useEffect(() => {
    const slots: Date[] = [];
    
    // Fixed slots in California time as requested
    const targetTimesInCa = [
      { h: 10, m: 15 },
      { h: 11, m: 15 },
      { h: 12, m: 15 },
      { h: 13, m: 15 },
      { h: 14, m: 15 },
      { h: 15, m: 15 },
      { h: 16, m: 15 },
      { h: 17, m: 0 }
    ];

    targetTimesInCa.forEach(time => {
      // 1. We MUST use the date from selectedDate but interpret it as CA date
      // We force the string format to ensure fromZonedTime works with the intended day
      const year = selectedDate.getFullYear();
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const day = String(selectedDate.getDate()).padStart(2, '0');
      const timeStr = `${String(time.h).padStart(2, '0')}:${String(time.m).padStart(2, '0')}:00`;
      
      // Interpret "2026-04-28 10:15:00" specifically as a California time
      const absoluteSlot = fromZonedTime(`${year}-${month}-${day} ${timeStr}`, CALIFORNIA_TIMEZONE);

      // Check if slot is in the future AND not already booked
      const now = new Date();
      // Give a 15-min grace period (people can book a slot that started 15 mins ago)
      const bufferNow = addMinutes(now, 15); 
      const isBooked = bookedSlots.includes(absoluteSlot.toISOString());
      
      if (isBefore(now, addMinutes(absoluteSlot, 15)) && !isBooked) {
        slots.push(absoluteSlot);
      }
    });

    setAvailableSlots(slots);
  }, [selectedDate, bookedSlots]);

  const nextDay = () => setSelectedDate(prev => addDays(prev, 1));
  const prevDay = () => {
    const prev = addDays(selectedDate, -1);
    if (!isBefore(prev, startOfToday())) {
      setSelectedDate(prev);
    }
  };

  const isSelectedWeekend = isWeekend(selectedDate);

  return (
    <div className="bg-white rounded-2xl shadow-xl p-6 border border-gray-100" id="calendar-container">
      <div className="flex items-center justify-between mb-8">
        <button 
          onClick={prevDay}
          disabled={isSameDay(selectedDate, startOfToday())}
          className="p-2 hover:bg-gray-100 rounded-full disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          id="prev-day-btn"
        >
          <ChevronLeft className="w-6 h-6 text-[#001B3D]" />
        </button>
        <div className="text-center">
          <h3 className="text-2xl font-bold text-[#001B3D]" id="current-date">
            {format(selectedDate, 'EEEE, d MMMM')}
          </h3>
          <p className="text-sm text-gray-500 font-medium tracking-wide uppercase">
            {isSelectedWeekend ? 'Fim de semana (Não disponível)' : 'Horários disponíveis'}
          </p>
        </div>
        <button 
          onClick={nextDay}
          className="p-2 hover:bg-gray-100 rounded-full transition-colors"
          id="next-day-btn"
        >
          <ChevronRight className="w-6 h-6 text-[#001B3D]" />
        </button>
      </div>

      {!isSelectedWeekend ? (
        <div className="relative min-h-[200px]">
          {loading && (
            <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] z-10 flex items-center justify-center rounded-xl">
              <Loader2 className="w-8 h-8 text-[#B01E5B] animate-spin" />
            </div>
          )}
          
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4" id="slots-grid">
            {availableSlots.length > 0 ? (
              availableSlots.map((slot, idx) => {
                const userTime = format(slot, 'HH:mm');
                const isActive = activeSlot && isSameDay(activeSlot, slot) && activeSlot.getTime() === slot.getTime();

                return (
                  <button
                    key={idx}
                    id={`slot-${idx}`}
                    onClick={() => {
                      setActiveSlot(slot);
                      onSelectSlot(slot);
                    }}
                    className={cn(
                      "flex items-center justify-center gap-2 p-4 rounded-xl border-2 transition-all duration-200",
                      isActive 
                        ? "bg-[#B01E5B] border-[#B01E5B] text-white shadow-lg transform scale-105" 
                        : "border-gray-100 hover:border-[#B01E5B] hover:bg-magenta-50 text-gray-700"
                    )}
                  >
                    <Clock className={cn("w-4 h-4", isActive ? "text-white" : "text-[#B01E5B]")} />
                    <span className="font-semibold">{userTime}</span>
                  </button>
                );
              })
            ) : (
              <p className="col-span-full text-center py-12 text-gray-400 italic">
                Não há mais horários disponíveis para hoje.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="py-12 bg-gray-50 rounded-xl text-center">
          <Clock className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-500">Por favor, selecione um dia útil (Segunda a Sexta).</p>
        </div>
      )}
      
      <div className="mt-8 flex items-start gap-3 p-4 bg-[#001B3D]/5 rounded-xl border border-[#001B3D]/10">
        <div className="bg-[#001B3D] p-1.5 rounded-lg shrink-0">
          <Clock className="w-4 h-4 text-white" />
        </div>
        <p className="text-sm text-[#001B3D]/80">
          <strong>Atenção:</strong> Os horários acima estão sendo exibidos no 
          <strong> seu fuso horário local</strong>. A consultoria será realizada por chamada de vídeo.
        </p>
      </div>
    </div>
  );
}
