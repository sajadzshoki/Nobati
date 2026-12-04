import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import SupportTicket, { type TicketCategory, type TicketStatus } from '#models/support_ticket'
import Notification from '#models/notification'
import User from '#models/user'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export default class SupportService {
  async listMine(userId: string, filter: PaginationInput = {}) {
    const q = SupportTicket.query().where('user_id', userId).orderBy('created_at', 'desc')
    return paginateQuery(q, filter, (t) => this.serialize(t))
  }

  async create(
    userId: string,
    input: { subject: string; category?: TicketCategory; message: string }
  ) {
    const created = await SupportTicket.create({
      id: newId(),
      userId,
      subject: input.subject.trim(),
      category: input.category ?? 'other',
      message: input.message.trim(),
      status: 'open',
      assignedAdminId: null,
      adminReply: null,
      repliedAt: null,
    })
    return this.serialize(created)
  }

  async listAdmin(filter: PaginationInput & { status?: TicketStatus; q?: string } = {}) {
    const q = SupportTicket.query().orderBy('created_at', 'desc')
    if (filter.status) q.where('status', filter.status)
    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim()}%`
      q.where((sub) => {
        sub.whereILike('subject', needle).orWhereILike('message', needle)
      })
    }
    const result = await paginateQuery(q, filter)
    const userIds = [...new Set(result.items.map((t) => t.userId))]
    const users = userIds.length ? await User.query().whereIn('id', userIds) : []
    const userMap = new Map(users.map((u) => [u.id, u]))

    return {
      items: result.items.map((t) => {
        const u = userMap.get(t.userId)
        return {
          ...this.serialize(t),
          userName: u
            ? [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.phone
            : 'کاربر',
          userPhone: u?.phone ?? null,
        }
      }),
      meta: result.meta,
    }
  }

  async reply(
    actorUserId: string,
    ticketId: string,
    input: { status: TicketStatus; adminReply?: string },
    ctx?: AuditRequestContext
  ) {
    const updated = await db.transaction(async (trx) => {
      const ticket = await SupportTicket.query({ client: trx })
        .where('id', ticketId)
        .forUpdate()
        .first()
      if (!ticket) throw AppException.notFound('تیکت پیدا نشد.')

      const beforeState = { status: ticket.status, adminReply: ticket.adminReply }
      ticket.status = input.status
      ticket.assignedAdminId = actorUserId
      if (input.adminReply?.trim()) {
        ticket.adminReply = input.adminReply.trim()
        ticket.repliedAt = DateTime.now()
      }
      await ticket.save()

      if (input.adminReply?.trim()) {
        await Notification.create(
          {
            id: newId(),
            userId: ticket.userId,
            type: 'support',
            title: `پاسخ پشتیبانی: ${ticket.subject}`,
            body: input.adminReply.trim().slice(0, 220),
            actionUrl: '/support',
            isRead: false,
            readAt: null,
          },
          { client: trx }
        )
      }

      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.support.reply',
          targetType: 'support_ticket',
          targetId: ticket.id,
          beforeState,
          afterState: { status: ticket.status, adminReply: ticket.adminReply },
          ...ctx,
        },
        trx
      )
      return ticket
    })

    return this.serialize(updated)
  }

  serialize(t: SupportTicket) {
    return {
      id: t.id,
      userId: t.userId,
      subject: t.subject,
      category: t.category,
      message: t.message,
      status: t.status,
      assignedAdminId: t.assignedAdminId,
      adminReply: t.adminReply,
      repliedAt: t.repliedAt?.toISO() ?? null,
      createdAt: t.createdAt.toISO(),
      updatedAt: t.updatedAt.toISO(),
    }
  }
}
