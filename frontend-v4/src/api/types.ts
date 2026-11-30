import type { components } from './schema'

type Schemas = components['schemas']

export type Direction = 'FROM_HUB' | 'TO_SCHOOL'

export type Me = Schemas['MeView']
/** 후불 정산 v3 필드 중 OpenAPI에 빠진 것을 더한다. */
export type Settlement = Schemas['SettlementView'] & {
  myConfirmed?: boolean
  payable?: boolean
  autoFinalizeAt?: string | null
}
export type Party = Omit<Schemas['PartyView'], 'settlement'> & {
  settlement?: Settlement | null
  paymentFlowVersion?: number
}
export type PartyStatus = NonNullable<Party['status']>
export type Member = Schemas['MemberView']
export type LatestRequest = Schemas['RequestView']
export type Board = Schemas['Board']
export type BoardCard = Schemas['PartyCard']
export type DemoProgress = Schemas['Progress']

/** GET /api/config. OpenAPI에는 Map으로만 나와 직접 적는다. */
export interface Config {
  rules: { maxDelayMinutes: number; minSavingRate: number }
  sampleDropoffs: { name: string; lat: number; lon: number }[]
  schools: { name: string; emailDomain: string }[]
  mailEnabled: boolean
  simulatedPayment: boolean
  simulatedRoute: boolean
  now: string
  demo: boolean
  paymentFlowVersion: number
}

/** GET /api/state. 서버는 값이 없을 때 null 대신 빈 문자열을 보내므로 normalizeState로 정리한다. */
export interface AppState {
  now: string
  latestRequest: LatestRequest | null
  restricted: boolean
  restriction: string | null
  transferRestricted: boolean
  settledParty: Party | null
  parties: Party[]
}
