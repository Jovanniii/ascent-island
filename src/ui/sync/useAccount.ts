import { useState } from 'react'
import { useCompte } from '../../socle/comptes/index.ts'
import { askAccount, type Account, type AccountAction } from '../../sync/cloud.ts'

/** Le compte, lu une fois pour toute la section des réglages. La brique ne connaît que les demandes communes : le prénom et la visite passent par la même porte. */
export function useAccount() {
  const [account, setAccount] = useState<Account | null>(null)
  const { etat, occupe, souci, agir } = useCompte(async (action) => {
    const r = await askAccount(action)
    setAccount(r)
    return r
  })
  return {
    state: etat && account ? { ...account, etat } : null,
    busy: occupe,
    problem: souci,
    send: (action: AccountAction) => agir(action as Parameters<typeof agir>[0]),
  }
}
export type AccountHandle = ReturnType<typeof useAccount>
