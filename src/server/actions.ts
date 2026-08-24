'use server'

import { signIn, signOut } from './auth'

export async function startSignIn(next?: string) {
  await signIn('google', { redirectTo: next && next.startsWith('/app') ? next : '/app' })
}

export async function endSession() {
  await signOut({ redirectTo: '/' })
}
