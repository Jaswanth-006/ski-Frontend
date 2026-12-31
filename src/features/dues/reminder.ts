import { inr } from '@/lib/format'
import { formatDay } from '@/lib/date'

/** A wa.me number: country code first, digits only. Null when it can't be a phone number. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^0+/, '')
  if (digits.length === 10) return `91${digits}`
  return digits.length >= 11 && digits.length <= 15 ? digits : null
}

/** Opens WhatsApp with the reminder typed in; the person still presses Send themselves. */
export function reminderLink(party: {
  name: string
  phone?: string | null
  balance: number
  empties: number
  asOf: string
}): string | null {
  const number = whatsappNumber(party.phone)
  if (!number) return null
  const parts = [
    party.balance > 0 ? `₹${inr(party.balance, true)}` : null,
    party.empties > 0 ? `${party.empties} empty cylinder${party.empties === 1 ? '' : 's'}` : null,
  ].filter(Boolean)
  if (!parts.length) return null
  const text = `Dear ${party.name}, as on ${formatDay(party.asOf)} our books show ${parts.join(' and ')} pending from you. Please check and settle. Thank you.`
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}
