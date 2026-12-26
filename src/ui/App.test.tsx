// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App.tsx'

describe('App', () => {
  it("affiche le nom de l'application et sa version", () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Ascent' })).toBeTruthy()
    expect(screen.getByText(/Version/)).toBeTruthy()
  })
})
