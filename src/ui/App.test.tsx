// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLocalStore } from '../storage/store.ts'
import { App } from './App.tsx'

function memoryStore() {
  const m = new Map<string, string>()
  return createLocalStore({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) })
}

describe('App', () => {
  afterEach(() => cleanup())
  vi.spyOn(console, 'error').mockImplementation(() => {})

  it("accueille sur une île vide et installe un premier habitant", () => {
    const store = memoryStore()
    render(<App store={store} />)
    expect(screen.getByRole('heading', { name: 'Bienvenue sur ton île' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Installer mon premier habitant' }))
    fireEvent.change(screen.getByLabelText('Ton habitude'), { target: { value: 'Marcher 20 min' } })
    fireEvent.click(screen.getByRole('radio', { name: '2 fois par semaine' }))
    fireEvent.click(screen.getByRole('button', { name: 'Installer Marius' }))
    const habit = screen.getByRole('button', { name: /Marcher 20 min, habitude de Marius le fermier/ })
    expect(habit.getAttribute('aria-pressed')).toBe('false')
    act(() => fireEvent.click(habit))
    expect(screen.getByRole('button', { name: /Marcher 20 min, habitude de Marius/ }).getAttribute('aria-pressed')).toBe('true')
    expect(store.load()?.habits[0]?.timesPerWeek).toBe(2)
  })

  it('ajoute une tâche urgente et un objectif', () => {
    render(<App store={memoryStore()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Installer mon premier habitant' }))
    fireEvent.change(screen.getByLabelText('Ton habitude'), { target: { value: 'Lire' } })
    fireEvent.click(screen.getByRole('button', { name: 'Installer Marius' }))
    fireEvent.click(screen.getByRole('button', { name: '＋ Tâche' }))
    fireEvent.click(screen.getByRole('button', { name: /^Ajouter une tâche/ }))
    fireEvent.change(screen.getByLabelText('La tâche'), { target: { value: 'Payer la facture' } })
    fireEvent.click(screen.getByRole('button', { name: '⚡ Urgente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    expect(screen.getByRole('button', { name: '1 orage urgent' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '＋ Ajouter un objectif' }))
    fireEvent.change(screen.getByLabelText('Ton objectif'), { target: { value: 'Courir un semi' } })
    fireEvent.click(screen.getByRole('button', { name: 'Partir en cordée' }))
    expect(screen.getByRole('button', { name: /Valider l'étape suivante de Courir un semi : Camp 1/ })).toBeTruthy()
  })

  it("met toute l'île en vacances, puis rentre", () => {
    const store = memoryStore()
    render(<App store={store} demo />)
    fireEvent.click(screen.getByRole('button', { name: 'Les habitants et les réglages' }))
    fireEvent.click(screen.getByRole('button', { name: /Mettre toute l'île en vacances/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Partir en vacances' }))
    expect(screen.getByRole('button', { name: /Cuisiner maison.*en vacances, pas attendue/ })).toBeTruthy()
    expect(store.load()?.vacation).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /En vacances jusqu'au/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Je suis rentré' }))
    expect(screen.queryByRole('button', { name: /En vacances jusqu'au/ })).toBeNull()
  })

  it("ouvre l'île de démonstration avec ses habitants", () => {
    render(<App store={memoryStore()} demo />)
    expect(screen.getByText('Île de démonstration')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Cuisiner maison, habitude de Rose la boulangère/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Chronique de l'île/ }))
    fireEvent.click(screen.getByRole('button', { name: "Deux semaines d'absence" }))
    expect(screen.getAllByText(/Aujourd'hui|Hier/).length).toBeGreaterThan(0)
  })
})
