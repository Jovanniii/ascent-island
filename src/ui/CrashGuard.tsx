import { Component, type ReactNode } from 'react'
import { signaler } from '../socle/erreurs/index.ts'

/** À la place d'une appli blanche quand un écran casse : l'île est enregistrée sur le téléphone, il suffit de rouvrir. */
export class CrashGuard extends Component<{ children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false }

  static getDerivedStateFromError() {
    return { crashed: true }
  }

  override componentDidCatch(error: unknown) {
    void signaler(error)
  }

  override render() {
    if (!this.state.crashed) return this.props.children
    return (
      <main className="crash" role="alert">
        <h1>L'appli a planté</h1>
        <p>Ton île est intacte sur ce téléphone. L'erreur est signalée toute seule.</p>
        <button className="btn primary" type="button" onClick={() => location.reload()}>Rouvrir l'île</button>
      </main>
    )
  }
}
