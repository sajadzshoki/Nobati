import type { ApiHttpClient } from '~/services/api/http-client'
import type { SupportTicketCategory, SupportTicketItem } from '~/types/wave6'
import type { AuthSession } from '~/types/user'
import { ServiceError } from '~/utils/errors'

export interface SupportService {
  listMine(): Promise<SupportTicketItem[]>
  create(input: {
    subject: string
    category?: SupportTicketCategory
    message: string
  }): Promise<SupportTicketItem>
}

export class ApiSupportService implements SupportService {
  constructor(private readonly http: ApiHttpClient) {}

  async listMine(): Promise<SupportTicketItem[]> {
    const res = await this.http.request<{ items: SupportTicketItem[] }>('/support/tickets', {
      query: { page: 1, perPage: 50 }
    })
    return res.items ?? []
  }

  async create(input: {
    subject: string
    category?: SupportTicketCategory
    message: string
  }): Promise<SupportTicketItem> {
    return this.http.request<SupportTicketItem>('/support/tickets', {
      method: 'POST',
      body: input
    })
  }
}

const mockTickets: SupportTicketItem[] = []

export class MockSupportService implements SupportService {
  private readonly sessionCookie = tryUseNuxtApp()
    ? useCookie<AuthSession | null>('wq_session')
    : null

  async listMine(): Promise<SupportTicketItem[]> {
    await delay()
    const uid = this.sessionCookie?.value?.user.id
    if (!uid) return []
    return mockTickets.filter(t => t.userId === uid)
  }

  async create(input: {
    subject: string
    category?: SupportTicketCategory
    message: string
  }): Promise<SupportTicketItem> {
    await delay(150)
    const uid = this.sessionCookie?.value?.user.id
    if (!uid) throw ServiceError.unauthorized()
    const now = new Date().toISOString()
    const ticket: SupportTicketItem = {
      id: `tkt_${Date.now()}`,
      userId: uid,
      subject: input.subject.trim(),
      category: input.category ?? 'other',
      message: input.message.trim(),
      status: 'open',
      adminReply: null,
      repliedAt: null,
      createdAt: now,
      updatedAt: now
    }
    mockTickets.unshift(ticket)
    return ticket
  }
}
