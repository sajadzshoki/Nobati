import type { Business } from '~/types/business'
import type { EntityId } from '~/types/common'
import type { UpdateBusinessInput } from '~/types/owner'

interface MockOwnerBusinessState {
  created?: Business[]
  patches?: Record<EntityId, Partial<Business>>
}

const COOKIE_NAME = 'wq_owner_businesses'

function cookie() {
  return useCookie<MockOwnerBusinessState | null>(COOKIE_NAME, {
    default: () => null,
    sameSite: 'lax',
    maxAge: 365 * 24 * 60 * 60
  })
}

function canUseCookie(): boolean {
  return Boolean(tryUseNuxtApp())
}

function readState(): MockOwnerBusinessState {
  if (!canUseCookie()) return {}
  return cookie().value ?? {}
}

function writeState(state: MockOwnerBusinessState): void {
  if (!canUseCookie()) return
  cookie().value = state
}

export function resolveMockBusinesses(seed: readonly Business[]): Business[] {
  const state = readState()
  const patches = state.patches ?? {}
  return [...seed, ...(state.created ?? [])].map((b) => {
    const patch = patches[b.id]
    if (!patch) return { ...b }
    return {
      ...b,
      ...patch,
      address: patch.address ? { ...b.address, ...patch.address } : b.address
    }
  })
}

export function persistCreatedMockBusiness(business: Business): void {
  const state = readState()
  writeState({ ...state, created: [...(state.created ?? []), business] })
}

export function persistMockBusinessPatch(id: EntityId, input: UpdateBusinessInput): void {
  const state = readState()
  const prev = state.patches?.[id] ?? {}
  const nextPatch: Partial<Business> = { ...prev }
  if (input.name !== undefined) nextPatch.name = input.name.trim()
  if (input.categoryId !== undefined) nextPatch.categoryId = input.categoryId
  if (input.description !== undefined) nextPatch.description = input.description.trim()
  if (input.phone !== undefined) nextPatch.phone = input.phone?.trim() || undefined
  if (input.concurrentCapacity !== undefined) nextPatch.concurrentCapacity = input.concurrentCapacity
  if (input.paymentMode !== undefined) nextPatch.paymentMode = input.paymentMode
  if (input.cancelMinMinutesBeforeStart !== undefined) {
    nextPatch.cancelMinMinutesBeforeStart = input.cancelMinMinutesBeforeStart
  }
  if (input.timezone !== undefined) nextPatch.timezone = input.timezone
  if (input.city !== undefined || input.district !== undefined || input.street !== undefined) {
    nextPatch.address = {
      city: input.city?.trim() ?? prev.address?.city ?? '',
      district: input.district?.trim() ?? prev.address?.district ?? '',
      ...(input.street !== undefined
        ? (input.street?.trim() ? { street: input.street.trim() } : {})
        : (prev.address?.street ? { street: prev.address.street } : {}))
    }
  }

  const created = (state.created ?? []).map(b =>
    b.id === id
      ? {
          ...b,
          ...nextPatch,
          address: nextPatch.address ? { ...b.address, ...nextPatch.address } : b.address
        }
      : b
  )

  writeState({
    ...state,
    patches: { ...state.patches, [id]: nextPatch },
    ...(state.created ? { created } : {})
  })
}
