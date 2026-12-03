import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import User, { type AdminRole } from '#models/user'
import { ADMIN_ROLES } from '#services/admin/system_admin'
import { normalizeIranianMobile } from '#utils/phone'
import { newId } from '#utils/id'

export default class AdminGrant extends BaseCommand {
  static commandName = 'admin:grant'
  static description =
    'Grant or revoke system admin access for a mobile number (creates the user if needed)'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'Iranian mobile number (e.g. 09120000000)' })
  declare phone: string

  @args.string({
    description: 'Admin role: super_admin | ops_support | finance_ops | moderator | none',
    required: false,
  })
  declare role: string

  @flags.string({ description: 'Optional first name when creating a new admin user' })
  declare firstName: string

  @flags.string({ description: 'Optional last name when creating a new admin user' })
  declare lastName: string

  async run() {
    const normalized = normalizeIranianMobile(this.phone)
    if (!normalized) {
      this.logger.error(`Invalid Iranian mobile number: ${this.phone}`)
      this.exitCode = 1
      return
    }

    const rawRole = (this.role || 'super_admin').trim()
    if (rawRole !== 'none' && !(ADMIN_ROLES as readonly string[]).includes(rawRole)) {
      this.logger.error(
        `Invalid role "${rawRole}". Expected one of: ${ADMIN_ROLES.join(', ')}, none`
      )
      this.exitCode = 1
      return
    }

    const nextRole: AdminRole | null = rawRole === 'none' ? null : (rawRole as AdminRole)
    let user = await User.query().where('phone', normalized).first()

    if (!user) {
      if (!nextRole) {
        this.logger.error(`No user found with phone ${normalized}`)
        this.exitCode = 1
        return
      }
      user = await User.create({
        id: newId(),
        phone: normalized,
        firstName: this.firstName?.trim() || 'مدیر',
        lastName: this.lastName?.trim() || 'سیستم',
        avatarUrl: null,
        avatarStorageKey: null,
        status: 'active',
        isSystemAdmin: true,
        adminRole: nextRole,
        marketingOptIn: false,
      })
      this.logger.success(`Created admin user ${normalized} with role "${nextRole}".`)
      return
    }

    if (user.deletedAt) {
      this.logger.error(`User ${normalized} is soft-deleted and cannot be granted admin access.`)
      this.exitCode = 1
      return
    }

    user.adminRole = nextRole
    user.isSystemAdmin = nextRole !== null
    await user.save()
    this.logger.success(
      nextRole
        ? `Updated ${normalized} to admin role "${nextRole}".`
        : `Revoked admin access from ${normalized}.`
    )
  }
}
