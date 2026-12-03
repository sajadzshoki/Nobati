import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Profession from '#models/profession'
import CategoryProfession from '#models/category_profession'
import BusinessCategory from '#models/business_category'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export interface AdminProfessionListFilter extends PaginationInput {
  q?: string
  isActive?: boolean
  categoryId?: string
}

export interface AdminProfessionInput {
  name: string
  slug: string
  description?: string
  isActive?: boolean
  sortOrder?: number
  categoryIds?: string[]
}

export default class AdminProfessionsService {
  async list(filter: AdminProfessionListFilter = {}) {
    const q = Profession.query().whereNull('deleted_at')
    if (filter.isActive !== undefined) q.where('is_active', filter.isActive)
    if (filter.categoryId) {
      const links = await CategoryProfession.query().where('category_id', filter.categoryId)
      const profIds = links.map((l) => l.professionId)
      if (profIds.length === 0) {
        return {
          items: [],
          meta: {
            total: 0,
            page: 1,
            perPage: filter.perPage ? Number(filter.perPage) : 25,
            lastPage: 1,
          },
        }
      }
      q.whereIn('id', profIds)
    }
    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim()}%`
      q.where((sub) => {
        sub.whereILike('name', needle).orWhereILike('slug', needle)
      })
    }
    q.orderBy('sort_order', 'asc').orderBy('name', 'asc')

    const result = await paginateQuery(q, filter)
    const profIds = result.items.map((p) => p.id)
    const links = profIds.length
      ? await CategoryProfession.query().whereIn('profession_id', profIds)
      : []
    const catIds = [...new Set(links.map((l) => l.categoryId))]
    const cats = catIds.length ? await BusinessCategory.query().whereIn('id', catIds) : []
    const catNameMap = new Map(cats.map((c) => [c.id, c.name]))
    const profCatsMap = new Map<string, string[]>()
    for (const l of links) {
      const arr = profCatsMap.get(l.professionId) ?? []
      arr.push(l.categoryId)
      profCatsMap.set(l.professionId, arr)
    }

    return {
      items: result.items.map((p) => {
        const linkedCatIds = profCatsMap.get(p.id) ?? []
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          description: p.description,
          isActive: Boolean(p.isActive),
          sortOrder: p.sortOrder,
          categoryIds: linkedCatIds,
          categoryNames: linkedCatIds.map((cid) => catNameMap.get(cid)).filter(Boolean) as string[],
          createdAt: p.createdAt.toISO(),
        }
      }),
      meta: result.meta,
    }
  }

  async create(actorUserId: string, input: AdminProfessionInput, ctx?: AuditRequestContext) {
    const slug = input.slug.trim().toLowerCase()
    const clash = await Profession.query().where('slug', slug).whereNull('deleted_at').first()
    if (clash) {
      throw AppException.conflict(
        'SLUG_IN_USE',
        'این شناسهٔ یکتا (slug) قبلاً ثبت شده است.',
        'slug'
      )
    }

    const prof = await db.transaction(async (trx) => {
      const created = await Profession.create(
        {
          id: newId(),
          slug,
          name: input.name.trim(),
          description: input.description?.trim() ?? '',
          isActive: input.isActive ?? true,
          sortOrder: input.sortOrder ?? 0,
          deletedAt: null,
        },
        { client: trx }
      )

      if (input.categoryIds?.length) {
        for (const catId of [...new Set(input.categoryIds)]) {
          await CategoryProfession.create(
            { id: newId(), categoryId: catId, professionId: created.id },
            { client: trx }
          )
        }
      }

      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.profession.create',
          targetType: 'profession',
          targetId: created.id,
          afterState: { slug: created.slug, name: created.name, isActive: created.isActive },
          ...ctx,
        },
        trx
      )
      return created
    })

    return {
      id: prof.id,
      slug: prof.slug,
      name: prof.name,
      description: prof.description,
      isActive: prof.isActive,
      sortOrder: prof.sortOrder,
      categoryIds: input.categoryIds ?? [],
    }
  }

  async update(
    actorUserId: string,
    professionId: string,
    input: Partial<AdminProfessionInput>,
    ctx?: AuditRequestContext
  ) {
    const prof = await Profession.query().where('id', professionId).whereNull('deleted_at').first()
    if (!prof) throw AppException.notFound('حرفه پیدا نشد.')

    if (input.slug !== undefined) {
      const slug = input.slug.trim().toLowerCase()
      const clash = await Profession.query()
        .where('slug', slug)
        .whereNot('id', prof.id)
        .whereNull('deleted_at')
        .first()
      if (clash) {
        throw AppException.conflict(
          'SLUG_IN_USE',
          'این شناسهٔ یکتا (slug) قبلاً ثبت شده است.',
          'slug'
        )
      }
      prof.slug = slug
    }

    const beforeState = {
      name: prof.name,
      slug: prof.slug,
      description: prof.description,
      isActive: prof.isActive,
      sortOrder: prof.sortOrder,
    }

    if (input.name !== undefined) prof.name = input.name.trim()
    if (input.description !== undefined) prof.description = input.description.trim()
    if (input.isActive !== undefined) prof.isActive = input.isActive
    if (input.sortOrder !== undefined) prof.sortOrder = input.sortOrder

    await db.transaction(async (trx) => {
      prof.useTransaction(trx)
      await prof.save()
      if (input.categoryIds !== undefined) {
        await CategoryProfession.query({ client: trx }).where('profession_id', prof.id).delete()
        for (const catId of [...new Set(input.categoryIds)]) {
          await CategoryProfession.create(
            { id: newId(), categoryId: catId, professionId: prof.id },
            { client: trx }
          )
        }
      }
      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.profession.update',
          targetType: 'profession',
          targetId: prof.id,
          beforeState,
          afterState: {
            name: prof.name,
            slug: prof.slug,
            description: prof.description,
            isActive: prof.isActive,
            sortOrder: prof.sortOrder,
          },
          ...ctx,
        },
        trx
      )
    })

    return {
      id: prof.id,
      slug: prof.slug,
      name: prof.name,
      description: prof.description,
      isActive: prof.isActive,
      sortOrder: prof.sortOrder,
    }
  }

  async setStatus(
    actorUserId: string,
    professionId: string,
    isActive: boolean,
    ctx?: AuditRequestContext
  ) {
    return this.update(actorUserId, professionId, { isActive }, ctx)
  }

  async softDelete(actorUserId: string, professionId: string, ctx?: AuditRequestContext) {
    const prof = await Profession.query().where('id', professionId).whereNull('deleted_at').first()
    if (!prof) throw AppException.notFound('حرفه پیدا نشد.')

    const beforeState = { isActive: prof.isActive, deletedAt: null }
    await db.transaction(async (trx) => {
      prof.useTransaction(trx)
      prof.isActive = false
      prof.deletedAt = DateTime.now()
      await prof.save()
      await CategoryProfession.query({ client: trx }).where('profession_id', prof.id).delete()
      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.profession.delete',
          targetType: 'profession',
          targetId: prof.id,
          beforeState,
          afterState: { isActive: false, deletedAt: prof.deletedAt.toISO() },
          ...ctx,
        },
        trx
      )
    })

    return { deleted: true as const, id: prof.id }
  }
}
