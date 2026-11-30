'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckEmailScreen } from '@/components/auth/CheckEmailScreen'
import { Turnstile, useCaptcha } from '@/components/auth/Turnstile'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'
import { Spinner } from '@/components/ui/Spinner'
import { errorMessage } from '@/lib/utils'
import { PRIVACY_NOTICE_VERSION } from '@/lib/legal'

export default function SignupPage() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [yearOfStudy, setYearOfStudy] = useState('1')
  const [branchCourse, setBranchCourse] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false)
  const [confirmedAdult, setConfirmedAdult] = useState(false)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  
  const { showToast } = useToast()
  const router = useRouter()
  const supabase = createClient()
  const captcha = useCaptcha()

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail.endsWith('@stu.upes.ac.in')) {
      showToast('Please sign up with your college email address', 'error')
      return
    }
    
    if (!confirmedAdult) {
      showToast('GoodsMandi is only for people who are 18 or older', 'error')
      return
    }

    if (!acceptedTerms) {
      showToast('You must accept the terms of service', 'error')
      return
    }

    if (!acceptedPrivacy) {
      showToast('You must read the Privacy Notice and agree to it', 'error')
      return
    }

    if (captcha.enabled && !captcha.token) {
      showToast('Please wait for the security check to finish.', 'error')
      return
    }

    setLoading(true)

    try {
      const { error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            year_of_study: parseInt(yearOfStudy),
            branch_course: branchCourse.trim(),
            // Saved with your account as a record of what you agreed to
            adult_confirmed: true,
            terms_accepted: true,
            privacy_notice_version: PRIVACY_NOTICE_VERSION,
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          captchaToken: captcha.authToken,
        }
      })

      if (error) {
        console.error('Signup error:', JSON.stringify(error, null, 2), 'message:', error.message, 'status:', error.status, 'code:', error.code)
        showToast(error.message || 'Signup failed. Please try again.', 'error')
      } else {
        setSuccess(true)
        showToast('Account created. Now verify your email in Outlook.', 'success')
      }
    } catch (err) {
      console.error('Signup unexpected error:', JSON.stringify(err, null, 2), 'message:', errorMessage(err))
      showToast(errorMessage(err, 'An unexpected error occurred.'), 'error')
    } finally {
      setLoading(false)
      captcha.reset()
    }
  }

  if (success) {
    return (
      <CheckEmailScreen
        email={email.trim().toLowerCase()}
        intro="Your account is almost ready."
        onBack={() => router.push('/login')}
        backLabel="Verified? Go to log in"
      />
    )
  }

  return (
    <div className="glass-card p-8 rounded-lg w-full">
      <h2 className="text-2xl font-semibold text-slate-900 dark:text-white mb-3">Create an account</h2>
      <ol className="mb-6 space-y-1 rounded-md border border-emerald-200 dark:border-emerald-500/20 bg-emerald-50 dark:bg-emerald-500/[0.06] px-4 py-3 text-sm text-slate-700 dark:text-slate-300">
        <li><span className="font-semibold text-emerald-700 dark:text-emerald-400">1.</span> Fill in your details below and tap Sign Up.</li>
        <li><span className="font-semibold text-emerald-700 dark:text-emerald-400">2.</span> Open your college email in <span className="font-medium">Outlook</span> and click the verify link we send you.</li>
        <li><span className="font-semibold text-emerald-700 dark:text-emerald-400">3.</span> Come back and log in with your college email and password.</li>
      </ol>

      <form onSubmit={handleSignup} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
          <input
            type="text"
            value={fullName}
            maxLength={60}
            onChange={(e) => setFullName(e.target.value)}
            className="input-field w-full"
            placeholder="John Doe"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">College Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input-field w-full"
            placeholder="you@stu.upes.ac.in"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Password</label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-field w-full pr-11"
              placeholder="••••••••"
              required
              minLength={8}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              tabIndex={-1}
            >
              {showPassword ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Year of Study</label>
            <select
              value={yearOfStudy}
              onChange={(e) => setYearOfStudy(e.target.value)}
              className="input-field w-full appearance-none bg-white dark:bg-surface-900 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-900/10 dark:border-white/10"
              required
            >
              {[1, 2, 3, 4, 5].map(year => (
                <option key={year} value={year} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">Year {year}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Branch/Course</label>
            <input
              type="text"
              value={branchCourse}
              maxLength={60}
              onChange={(e) => setBranchCourse(e.target.value)}
              className="input-field w-full"
              placeholder="e.g. B.Tech CSE"
            />
          </div>
        </div>

        <div className="mt-2 space-y-3">
          <div className="flex items-start">
            <input
              type="checkbox"
              id="adult"
              checked={confirmedAdult}
              onChange={(e) => setConfirmedAdult(e.target.checked)}
              className="mt-1 mr-2 rounded border-slate-300 dark:border-slate-700 text-emerald-600 dark:text-emerald-500 focus:ring-emerald-500 bg-white dark:bg-slate-900"
            />
            <label htmlFor="adult" className="text-sm text-slate-600 dark:text-slate-400">
              I am 18 years old or older.
            </label>
          </div>
          <div className="flex items-start">
            <input
              type="checkbox"
              id="terms"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-1 mr-2 rounded border-slate-300 dark:border-slate-700 text-emerald-600 dark:text-emerald-500 focus:ring-emerald-500 bg-white dark:bg-slate-900"
            />
            <label htmlFor="terms" className="text-sm text-slate-600 dark:text-slate-400">
              I agree to the <Link href="/terms" target="_blank" className="text-emerald-600 dark:text-emerald-400 hover:underline">Terms of Service</Link> and certify I am a currently enrolled student of the college.
            </label>
          </div>
          <div className="flex items-start">
            <input
              type="checkbox"
              id="privacy"
              checked={acceptedPrivacy}
              onChange={(e) => setAcceptedPrivacy(e.target.checked)}
              className="mt-1 mr-2 rounded border-slate-300 dark:border-slate-700 text-emerald-600 dark:text-emerald-500 focus:ring-emerald-500 bg-white dark:bg-slate-900"
            />
            <label htmlFor="privacy" className="text-sm text-slate-600 dark:text-slate-400">
              I have read the <Link href="/privacy" target="_blank" className="text-emerald-600 dark:text-emerald-400 hover:underline">Privacy Notice</Link> and I agree that GoodsMandi may use my name, college email, year, branch, photo, listings, offers, messages and ratings as it describes. I can withdraw this at any time by deleting my account.
            </label>
          </div>
        </div>

        <Turnstile onToken={captcha.setToken} resetSignal={captcha.resetSignal} />

        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-2.5 flex justify-center items-center mt-4"
        >
          {loading ? <Spinner size="sm" /> : 'Sign Up'}
        </button>
      </form>

      <div className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
        Already have an account?{' '}
        <Link href="/login" className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 font-medium">
          Log in
        </Link>
      </div>
    </div>
  )
}
