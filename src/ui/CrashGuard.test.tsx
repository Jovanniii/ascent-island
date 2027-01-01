// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CrashGuard } from './CrashGuard.tsx'

afterEach(() => vi.restoreAllMocks())

it("remplace un écran cassé par un message, sans gêner le reste", () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = (): never => { throw new Error('cassé') }
  const { unmount } = render(<CrashGuard><p>Ton île</p></CrashGuard>)
  expect(screen.getByText('Ton île')).toBeTruthy()
  unmount()
  render(<CrashGuard><Broken /></CrashGuard>)
  expect(screen.getByRole('button', { name: "Rouvrir l'île" })).toBeTruthy()
})
