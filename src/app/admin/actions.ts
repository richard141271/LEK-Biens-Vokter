'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'

function normalizeEmail(value: FormDataEntryValue | null) {
  return String(value || '').trim().toLowerCase()
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function loginPath(error: string) {
  const query = new URLSearchParams({ error })
  return `/admin?${query.toString()}`
}

export async function adminSignIn(formData: FormData) {
  const email = normalizeEmail(formData.get('email'))
  const password = String(formData.get('password') || '')

  if (!isValidEmail(email) || !password) {
    redirect(loginPath('login-error'))
  }
  if (email.endsWith('@gmail.no')) {
    redirect(loginPath('gmail-address'))
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    const message = error.message.toLowerCase()
    if (message.includes('invalid login credentials')) {
      redirect(loginPath('invalid-login'))
    }
    if (message.includes('email not confirmed')) {
      redirect(loginPath('email-not-confirmed'))
    }
    redirect(loginPath('login-error'))
  }

  // Sjekk at brukeren er admin
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect(loginPath('login-error'))
  }

  const adminClient = await createAdminClient()
  const { data: profile } = await adminClient
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') {
    // Ikke admin - logg ut og returner feil
    await supabase.auth.signOut()
    redirect(loginPath('not-admin'))
  }

  redirect('/dashboard/admin')
}
