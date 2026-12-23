import { useEffect, useState } from 'react'
import { History, LogOut, ShieldCheck, User, X } from 'lucide-react'
import type { LocalUser } from '../lib/localStore'

interface AccountModalProps {
  open: boolean
  user: LocalUser | null
  historyCount: number
  onClose: () => void
  onSaveProfile: (input: {
    name: string
    email: string
    phone: string
    city: string
    occupation: string
  }) => void
  onSignOut: () => void
  onOpenHistory: () => void
}

export function AccountModal({
  open,
  user,
  historyCount,
  onClose,
  onSaveProfile,
  onSignOut,
  onOpenHistory,
}: AccountModalProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [occupation, setOccupation] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setName(user?.name ?? '')
      setEmail(user?.email ?? '')
      setPhone(user?.phone ?? '')
      setCity(user?.city ?? '')
      setOccupation(user?.occupation ?? '')
      setError(null)
    }
  }, [open, user])

  if (!open) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setError('Please enter your name.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.')
      return
    }
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 7) {
      setError('Please enter a valid phone number.')
      return
    }
    setError(null)
    onSaveProfile({ name, email, phone, city, occupation })
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white rounded-2xl border border-black/10 shadow-[0_24px_60px_rgba(0,0,0,0.18)] p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[#6E717A] hover:bg-[#F3F4F6] hover:text-[#141517] transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-1.5">
          <div className="w-9 h-9 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center">
            <User className="w-4.5 h-4.5" />
          </div>
          <div>
            <h2 className="text-[16px] font-semibold text-[#141517]">
              {user ? 'Your Profile' : 'Sign in (Optional)'}
            </h2>
            <p className="text-[12px] text-[#6E717A]">
              {user ? 'Update details or view saved edits' : 'Save your edit history on this device'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 mt-5">
          <div>
            <label className="block text-[12px] font-medium text-[#3B3E45] mb-1">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              className="w-full px-3 py-2.5 rounded-xl border border-black/12 bg-[#FAFAFC] text-[13.5px] text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5] transition"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#3B3E45] mb-1">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3 py-2.5 rounded-xl border border-black/12 bg-[#FAFAFC] text-[13.5px] text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5] transition"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#3B3E45] mb-1">Phone Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full px-3 py-2.5 rounded-xl border border-black/12 bg-[#FAFAFC] text-[13.5px] text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5] transition"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium text-[#3B3E45] mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Jaipur"
                className="w-full px-3 py-2.5 rounded-xl border border-black/12 bg-[#FAFAFC] text-[13.5px] text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5] transition"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#3B3E45] mb-1">Occupation</label>
              <input
                type="text"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                placeholder="e.g. Seller"
                className="w-full px-3 py-2.5 rounded-xl border border-black/12 bg-[#FAFAFC] text-[13.5px] text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5] transition"
              />
            </div>
          </div>

          {error && <p className="text-[12px] font-medium text-[#DC2626]">{error}</p>}

          <button
            type="submit"
            className="w-full py-2.5 rounded-full bg-[#141517] hover:bg-[#27292F] text-white text-[13.5px] font-semibold transition cursor-pointer mt-1"
          >
            {user ? 'Save Changes' : 'Continue & Save History'}
          </button>
        </form>

        {user && (
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenHistory()
              }}
              className="py-2 rounded-full border border-black/10 bg-[#FAFAFA] hover:bg-[#F1F2F4] text-[12.5px] font-medium text-[#2A2C32] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              History ({historyCount})
            </button>
            <button
              type="button"
              onClick={() => {
                onSignOut()
                onClose()
              }}
              className="py-2 rounded-full border border-black/10 bg-white hover:bg-[#FEF2F2] hover:text-[#DC2626] hover:border-[#FECACA] text-[12.5px] font-medium text-[#52555E] flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        )}

        <p className="mt-4 pt-3 border-t border-black/6 text-[11px] text-[#6E717A] flex items-center justify-center gap-1.5 text-center">
          <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
          Details are sent to the site owner; edit history stays in this browser.
        </p>
      </div>
    </div>
  )
}
