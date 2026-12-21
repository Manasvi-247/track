'use client'

import { useActionState, useState } from 'react'
import { Button, Input, Segmented } from 'antd'
import {
  signInWithPassword,
  signUpWithPassword,
  type FormState,
} from '@/server/passwordAuth'

type Mode = 'signin' | 'signup'

/**
 * Username and password, for signing in without a Google account.
 *
 * Two actions behind one form because the fields mostly overlap. Each mode
 * keeps its own action state, so flipping between them does not carry an
 * error from one into the other.
 */
export function PasswordForm({ next }: { next: string }) {
  const [mode, setMode] = useState<Mode>('signin')
  const [signInState, signIn, signingIn] = useActionState<FormState, FormData>(
    signInWithPassword,
    {},
  )
  const [signUpState, signUp, signingUp] = useActionState<FormState, FormData>(
    signUpWithPassword,
    {},
  )

  const state = mode === 'signin' ? signInState : signUpState
  const pending = mode === 'signin' ? signingIn : signingUp
  const status = (field: FormState['field']) =>
    state.error && (state.field === field || (!state.field && field !== 'confirm'))
      ? ('error' as const)
      : undefined

  return (
    <div>
      <Segmented
        block
        value={mode}
        onChange={(v) => setMode(v as Mode)}
        options={[
          { label: 'Sign in', value: 'signin' },
          { label: 'Create account', value: 'signup' },
        ]}
      />

      {/* Keyed so switching modes clears the password fields. */}
      <form key={mode} action={mode === 'signin' ? signIn : signUp} className="mt-4 space-y-3">
        <input type="hidden" name="next" value={next} />

        <label className="block">
          <span className="field-label">Username</span>
          <Input
            name="username"
            size="large"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            status={status('username')}
          />
        </label>

        <label className="block">
          <span className="field-label">Password</span>
          <Input.Password
            name="password"
            size="large"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            status={status('password')}
          />
        </label>

        {mode === 'signup' && (
          <label className="block">
            <span className="field-label">Confirm password</span>
            <Input.Password
              name="confirm"
              size="large"
              autoComplete="new-password"
              required
              status={status('confirm')}
            />
          </label>
        )}

        {state.error && (
          <p role="alert" className="text-[12.5px] text-danger-soft-fg">
            {state.error}
          </p>
        )}

        <Button
          type="primary"
          htmlType="submit"
          size="large"
          block
          loading={pending}
          className="!h-[46px] !font-semibold"
        >
          {mode === 'signin' ? 'Sign in' : 'Create account'}
        </Button>

        {mode === 'signup' && (
          <p className="text-[11.5px] leading-relaxed text-muted">
            This makes a new, empty account. To let someone into an account you already have, sign
            in to it and set a username and password under Settings.
          </p>
        )}
      </form>
    </div>
  )
}
