import { ulid } from 'ulid'

/** Opaque public identifiers (never sequential integers on the wire). */
export function newId(): string {
  return ulid()
}
