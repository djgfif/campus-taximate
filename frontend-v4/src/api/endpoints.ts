import { request, send } from './http'
import type { AppState, Board, Config, DemoProgress, Me } from './types'

const orNull = <T>(value: T | '' | undefined | null): T | null => (value === '' || value == null ? null : value)

export function normalizeState(raw: Record<string, unknown>): AppState {
  return {
    now: String(raw.now ?? new Date().toISOString()),
    latestRequest: orNull(raw.latestRequest as AppState['latestRequest']),
    restricted: Boolean(raw.restricted),
    restriction: orNull(raw.restriction as string),
    transferRestricted: Boolean(raw.transferRestricted),
    settledParty: orNull(raw.settledParty as AppState['settledParty']),
    parties: Array.isArray(raw.parties) ? (raw.parties as AppState['parties']) : [],
  }
}

export const api = {
  config: () => request<Config>('/config'),
  me: () => request<Me>('/me'),
  state: async () => normalizeState(await request<Record<string, unknown>>('/state')),
  board: () => request<Board>('/board'),

  signin: (email: string, password: string) => send('POST', '/auth/signin', { email, password }),
  logout: () => send('POST', '/auth/logout'),

  demoLogin: (account: string) => send('POST', '/demo/login', { account }),
  demoStatus: () => request<DemoProgress>('/demo/status'),
  demoMatch: (role: DemoRole) => send('POST', '/demo/match', { role }),
  demoNext: (role: DemoRole) => send('POST', '/demo/next', { role }),
  demoScenario: (scenario: string, role: DemoRole) => send('POST', '/demo/scenario', { scenario, role }),
  demoBoardParty: () => send('POST', '/demo/board-party'),
  demoAct: () => send('POST', '/demo/act'),
  demoAdvance: (minutes: number) => send('POST', '/demo/advance', { minutes }),
}

export type DemoRole = 'PAYER' | 'PASSENGER'
