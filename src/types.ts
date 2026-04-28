/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Consultation {
  id?: string;
  fullName: string;
  email: string;
  whatsapp: string;
  instagram: string;
  birthDate: string;
  city: string;
  state: string;
  country: string;
  scheduledAt: string; // ISO string
  duration: number;
  clientTimezone: string;
  createdAt: string;
}

export const ADMIN_EMAIL = "patriciapatitouradventure@gmail.com";
export const CALIFORNIA_TIMEZONE = "America/Los_Angeles";
export const START_HOUR = 10;
export const START_MINUTE = 15;
export const END_HOUR = 17;
export const END_MINUTE = 0;
export const SLOT_DURATION = 30; // minutes
