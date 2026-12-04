import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Notification, { type NotificationType } from '#models/notification'
import User from '#models/user'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export default class NotificationService {
  async listMine(userId: string, filter: PaginationInput = {}) {
    const q = Notification.query().where('user_id', userId).orderBy('created_at', 'desc')
    return paginateQuery(q, filter, (n) => this.serialize(n))
  }

  async unreadCount(userId: string): Promise<number> {
    const rows = await Notification.query()
      .where('user_id', userId)
      .where('is_read', false)
      .count('* as total')
    return Number(rows[0]?.$extras.total ?? rows[0]?.$extras.count ?? 0)
  }

  async markRead(userId: string, id: string) {
    const n = await Notification.query().where('id', id).where('user_id', userId).first()
    if (!n) throw AppException.notFound('اعلان پیدا نشد.')
    if (!n.isRead) {
      n.isRead = true
      n.readAt = DateTime.now()
      await n.save()
    }
    return this.serialize(n)
  }

  async markAllRead(userId: string) {
    await Notification.query()
      .where('user_id', userId)
      .where('is_read', false)
      .update({ isRead: true, readAt: DateTime.now().toSQL() })
    return { updated: true }
  }

  async broadcast(
    actorUserId: string,
    input: {
      userIds?: string[]
      type?: NotificationType
      title: string
      body: string
      actionUrl?: string | null
    },
    ctx?: AuditRequestContext
  ) {
    let targetIds: string[]
    if (input.userIds?.length) {
      targetIds = [...new Set(input.userIds)]
    } else {
      const activeUsers = await User.query()
        .whereNull('deleted_at')
        .where('status', 'active')
        .select('id')
      targetIds = activeUsers.map((u) => u.id)
    }

    await db.transaction(async (trx) => {
      for (const uid of targetIds) {
        await Notification.create(
          {
            id: newId(),
            userId: uid,
            type: input.type ?? 'system',
            title: input.title.trim(),
            body: input.body.trim(),
            actionUrl: input.actionUrl ?? null,
            isRead: false,
            readAt: null,
          },
          { client: trx }
        )
      }
      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.notification.broadcast',
          targetType: 'notification',
          targetId: 'broadcast',
          payload: { count: targetIds.length, title: input.title },
          ...ctx,
        },
        trx
      )
    })

    return { sentCount: targetIds.length }
  }

  serialize(n: Notification) {
    return {
      id: n.id,
      userId: n.userId,
      type: n.type,
      title: n.title,
      body: n.body,
      actionUrl: n.actionUrl,
      isRead: Boolean(n.isRead),
      readAt: n.readAt?.toISO() ?? null,
      createdAt: n.createdAt.toISO(),
    }
  }
}
