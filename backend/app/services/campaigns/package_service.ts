import { DateTime } from 'luxon'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Package from '#models/package'
import UserPackage, { type UserPackageSource } from '#models/user_package'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export interface PackageInput {
  name: string
  description?: string
  priceToman?: number
  isFreeGrant?: boolean
  validDays?: number
  includedCredits?: number
  scopeCategoryId?: string | null
  scopeBusinessId?: string | null
  isActive?: boolean
}

export default class PackageService {
  async list(filter: PaginationInput & { q?: string; isActive?: boolean } = {}) {
    const q = Package.query().whereNull('deleted_at').orderBy('created_at', 'desc')
    if (filter.isActive !== undefined) q.where('is_active', filter.isActive)
    if (filter.q?.trim()) q.whereILike('name', `%${filter.q.trim()}%`)
    return paginateQuery(q, filter, (p) => this.serialize(p))
  }

  async create(actorUserId: string, input: PackageInput, ctx?: AuditRequestContext) {
    const created = await Package.create({
      id: newId(),
      name: input.name.trim(),
      description: input.description?.trim() ?? '',
      priceToman: input.priceToman ?? 0,
      isFreeGrant: input.isFreeGrant ?? false,
      validDays: input.validDays ?? 30,
      includedCredits: input.includedCredits ?? 1,
      scopeCategoryId: input.scopeCategoryId ?? null,
      scopeBusinessId: input.scopeBusinessId ?? null,
      isActive: input.isActive ?? true,
      deletedAt: null,
    })

    await AuditLogger.record({
      actorUserId,
      action: 'admin.package.create',
      targetType: 'package',
      targetId: created.id,
      afterState: this.serialize(created),
      ...ctx,
    })
    return this.serialize(created)
  }

  async update(
    actorUserId: string,
    id: string,
    input: Partial<PackageInput>,
    ctx?: AuditRequestContext
  ) {
    const pkg = await Package.query().where('id', id).whereNull('deleted_at').first()
    if (!pkg) throw AppException.notFound('بسته پیدا نشد.')
    const beforeState = this.serialize(pkg)

    if (input.name !== undefined) pkg.name = input.name.trim()
    if (input.description !== undefined) pkg.description = input.description.trim()
    if (input.priceToman !== undefined) pkg.priceToman = input.priceToman
    if (input.isFreeGrant !== undefined) pkg.isFreeGrant = input.isFreeGrant
    if (input.validDays !== undefined) pkg.validDays = input.validDays
    if (input.includedCredits !== undefined) pkg.includedCredits = input.includedCredits
    if (input.scopeCategoryId !== undefined) pkg.scopeCategoryId = input.scopeCategoryId
    if (input.scopeBusinessId !== undefined) pkg.scopeBusinessId = input.scopeBusinessId
    if (input.isActive !== undefined) pkg.isActive = input.isActive

    await pkg.save()
    await AuditLogger.record({
      actorUserId,
      action: 'admin.package.update',
      targetType: 'package',
      targetId: pkg.id,
      beforeState,
      afterState: this.serialize(pkg),
      ...ctx,
    })
    return this.serialize(pkg)
  }

  async softDelete(actorUserId: string, id: string, ctx?: AuditRequestContext) {
    const pkg = await Package.query().where('id', id).whereNull('deleted_at').first()
    if (!pkg) throw AppException.notFound('بسته پیدا نشد.')
    pkg.isActive = false
    pkg.deletedAt = DateTime.now()
    await pkg.save()
    await AuditLogger.record({
      actorUserId,
      action: 'admin.package.delete',
      targetType: 'package',
      targetId: pkg.id,
      ...ctx,
    })
    return { deleted: true as const, id: pkg.id }
  }

  async grantToUser(
    trx: TransactionClientContract,
    input: {
      userId: string
      packageId: string
      source: UserPackageSource
      campaignId?: string | null
    }
  ) {
    const pkg = await Package.query({ client: trx })
      .where('id', input.packageId)
      .whereNull('deleted_at')
      .first()
    if (!pkg) throw AppException.notFound('بستهٔ پاداش پیدا نشد.')

    return UserPackage.create(
      {
        id: newId(),
        userId: input.userId,
        packageId: pkg.id,
        source: input.source,
        campaignId: input.campaignId ?? null,
        remainingUses: pkg.includedCredits,
        expiresAt: pkg.validDays > 0 ? DateTime.now().plus({ days: pkg.validDays }) : null,
      },
      { client: trx }
    )
  }

  async listForUser(userId: string) {
    const rows = await UserPackage.query().where('user_id', userId).orderBy('created_at', 'desc')
    const pkgIds = [...new Set(rows.map((r) => r.packageId))]
    const pkgs = pkgIds.length ? await Package.query().whereIn('id', pkgIds) : []
    const pkgMap = new Map(pkgs.map((p) => [p.id, p]))

    return rows.map((up) => {
      const p = pkgMap.get(up.packageId)
      return {
        id: up.id,
        packageId: up.packageId,
        packageName: p?.name ?? 'بسته',
        source: up.source,
        remainingUses: up.remainingUses,
        expiresAt: up.expiresAt?.toISO() ?? null,
        createdAt: up.createdAt.toISO(),
      }
    })
  }

  serialize(p: Package) {
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      priceToman: p.priceToman,
      isFreeGrant: Boolean(p.isFreeGrant),
      validDays: p.validDays,
      includedCredits: p.includedCredits,
      scopeCategoryId: p.scopeCategoryId,
      scopeBusinessId: p.scopeBusinessId,
      isActive: Boolean(p.isActive),
      createdAt: p.createdAt.toISO(),
    }
  }
}
