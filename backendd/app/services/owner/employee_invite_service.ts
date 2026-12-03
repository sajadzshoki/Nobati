import { DateTime } from 'luxon'
import { randomBytes } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import Employee from '#models/employee'
import EmployeeInvite from '#models/employee_invite'
import Business from '#models/business'
import User from '#models/user'
import BusinessMember from '#models/business_member'
import { newId } from '#utils/id'
import AppException from '#exceptions/app_exception'
import { normalizeIranianMobile } from '#utils/phone'
import { assertOwnedBusiness } from '#services/owner/owner_access'

const DEFAULT_INVITE_HOURS = 72

export default class EmployeeInviteService {
  /**
   * Owner creates a one-time invite for an employee phone.
   * Legacy direct phone-link remains disabled separately.
   */
  async createInvite(
    ownerUserId: string,
    businessId: string,
    employeeId: string,
    input?: { phone?: string; expiresInHours?: number }
  ) {
    const business = await assertOwnedBusiness(ownerUserId, businessId)
    const employee = await this.findEmployee(business.id, employeeId)
    if (employee.userId) {
      throw AppException.conflict('ALREADY_LINKED', 'این پرسنل هم‌اکنون به یک حساب متصل است.')
    }

    const phoneRaw = input?.phone?.trim() || employee.phone
    const phone = phoneRaw ? normalizeIranianMobile(phoneRaw) : null
    if (!phone) {
      throw AppException.validation(
        'شماره موبایل دعوت‌شونده الزامی است (روی پرسنل یا در بدنهٔ درخواست).',
        'phone'
      )
    }

    const hours = Math.min(Math.max(input?.expiresInHours ?? DEFAULT_INVITE_HOURS, 1), 168)
    const token = randomBytes(24).toString('base64url')

    // Revoke any outstanding open invites for this employee.
    await EmployeeInvite.query()
      .where('employee_id', employee.id)
      .whereNull('accepted_at')
      .whereNull('revoked_at')
      .update({ revoked_at: DateTime.now().toSQL(), updated_at: DateTime.now().toSQL() })

    const invite = await EmployeeInvite.create({
      id: newId(),
      token,
      businessId: business.id,
      employeeId: employee.id,
      phone,
      invitedByUserId: ownerUserId,
      expiresAt: DateTime.now().plus({ hours }),
      acceptedAt: null,
      revokedAt: null,
      acceptedByUserId: null,
    })

    employee.phone = phone
    await employee.save()

    return this.toOwnerDto(invite, business, employee)
  }

  async revokeInvite(ownerUserId: string, businessId: string, inviteId: string) {
    await assertOwnedBusiness(ownerUserId, businessId)
    const invite = await EmployeeInvite.query()
      .where('id', inviteId)
      .where('business_id', businessId)
      .first()
    if (!invite) throw AppException.notFound('دعوت پیدا نشد.')
    if (invite.acceptedAt) {
      throw AppException.conflict('ALREADY_ACCEPTED', 'این دعوت قبلاً پذیرفته شده است.')
    }
    if (!invite.revokedAt) {
      invite.revokedAt = DateTime.now()
      await invite.save()
    }
    return { id: invite.id, revoked: true }
  }

  async listForEmployee(ownerUserId: string, businessId: string, employeeId: string) {
    await assertOwnedBusiness(ownerUserId, businessId)
    await this.findEmployee(businessId, employeeId)
    const rows = await EmployeeInvite.query()
      .where('employee_id', employeeId)
      .orderBy('created_at', 'desc')
      .limit(20)
    return rows.map((i) => ({
      id: i.id,
      phone: i.phone,
      expiresAt: i.expiresAt.toISO(),
      acceptedAt: i.acceptedAt?.toISO() ?? null,
      revokedAt: i.revokedAt?.toISO() ?? null,
      status: this.statusOf(i),
      createdAt: i.createdAt.toISO(),
    }))
  }

  /** Pending invites for the authenticated user's phone (after OTP login). */
  async listMine(user: User) {
    const phone = normalizeIranianMobile(user.phone) ?? user.phone
    const rows = await EmployeeInvite.query()
      .where('phone', phone)
      .whereNull('accepted_at')
      .whereNull('revoked_at')
      .where('expires_at', '>', DateTime.now().toSQL()!)
      .orderBy('created_at', 'desc')

    const result = []
    for (const invite of rows) {
      const business = await Business.find(invite.businessId)
      const employee = await Employee.find(invite.employeeId)
      if (!business || !employee || employee.deletedAt) continue
      result.push({
        id: invite.id,
        token: invite.token,
        businessId: business.id,
        businessName: business.name,
        employeeId: employee.id,
        employeeName: employee.displayName,
        expiresAt: invite.expiresAt.toISO(),
      })
    }
    return result
  }

  async accept(user: User, token: string) {
    const phone = normalizeIranianMobile(user.phone) ?? user.phone
    const invite = await EmployeeInvite.query().where('token', token).first()
    if (!invite || invite.revokedAt) {
      throw AppException.notFound('دعوت معتبر پیدا نشد.')
    }
    if (invite.acceptedAt) {
      throw AppException.conflict('ALREADY_ACCEPTED', 'این دعوت قبلاً استفاده شده است.')
    }
    if (invite.expiresAt < DateTime.now()) {
      throw AppException.conflict('INVITE_EXPIRED', 'مهلت این دعوت به پایان رسیده است.')
    }
    if (invite.phone !== phone) {
      throw AppException.forbidden('این دعوت برای شمارهٔ دیگری صادر شده است.')
    }

    const employee = await Employee.query()
      .where('id', invite.employeeId)
      .whereNull('deleted_at')
      .first()
    if (!employee) throw AppException.notFound('پرسنل مربوط به دعوت پیدا نشد.')
    if (employee.userId && employee.userId !== user.id) {
      throw AppException.conflict('ALREADY_LINKED', 'این پرسنل به حساب دیگری متصل است.')
    }

    await db.transaction(async (trx) => {
      const locked = await EmployeeInvite.query({ client: trx })
        .where('id', invite.id)
        .forUpdate()
        .firstOrFail()
      if (locked.acceptedAt || locked.revokedAt || locked.expiresAt < DateTime.now()) {
        throw AppException.conflict('INVITE_NOT_OPEN', 'این دعوت دیگر قابل پذیرش نیست.')
      }

      locked.acceptedAt = DateTime.now()
      locked.acceptedByUserId = user.id
      await locked.save()

      const emp = await Employee.query({ client: trx })
        .where('id', locked.employeeId)
        .forUpdate()
        .firstOrFail()
      emp.userId = user.id
      emp.phone = locked.phone
      await emp.save()

      const existing = await BusinessMember.query({ client: trx })
        .where('business_id', locked.businessId)
        .where('user_id', user.id)
        .first()
      if (!existing) {
        await BusinessMember.create(
          {
            id: newId(),
            businessId: locked.businessId,
            userId: user.id,
            role: 'employee',
            employeeId: emp.id,
          },
          { client: trx }
        )
      } else if (!existing.employeeId) {
        existing.employeeId = emp.id
        existing.role = 'employee'
        await existing.save()
      }
    })

    return {
      businessId: invite.businessId,
      employeeId: invite.employeeId,
      linked: true,
    }
  }

  private statusOf(invite: EmployeeInvite): 'pending' | 'accepted' | 'revoked' | 'expired' {
    if (invite.acceptedAt) return 'accepted'
    if (invite.revokedAt) return 'revoked'
    if (invite.expiresAt < DateTime.now()) return 'expired'
    return 'pending'
  }

  private async findEmployee(businessId: string, employeeId: string) {
    const employee = await Employee.query()
      .where('id', employeeId)
      .where('business_id', businessId)
      .whereNull('deleted_at')
      .first()
    if (!employee) throw AppException.notFound('چنین پرسنلی در این کسب‌وکار ثبت نشده است.')
    return employee
  }

  private toOwnerDto(invite: EmployeeInvite, business: Business, employee: Employee) {
    return {
      id: invite.id,
      token: invite.token,
      businessId: business.id,
      employeeId: employee.id,
      phone: invite.phone,
      expiresAt: invite.expiresAt.toISO(),
      status: this.statusOf(invite),
      createdAt: invite.createdAt.toISO(),
    }
  }
}
