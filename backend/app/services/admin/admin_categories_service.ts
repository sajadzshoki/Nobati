import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import BusinessCategory from '#models/business_category'
import Business from '#models/business'
import CategoryProfession from '#models/category_profession'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export interface AdminCategoryListFilter extends PaginationInput {
  q?: string
  isActive?: boolean
  parentId?: string | 'root'
}

export interface AdminCategoryInput {
  name: string
  slug: string
  icon?: string
  sortOrder?: number
  parentId?: string | null
  isActive?: boolean
  imageUrl?: string | null
  professionIds?: string[]
}

export default class AdminCategoriesService {
  async list(filter: AdminCategoryListFilter = {}) {
    const q = BusinessCategory.query().whereNull('deleted_at')
    if (filter.isActive !== undefined) q.where('is_active', filter.isActive)
    if (filter.parentId === 'root') q.whereNull('parent_id')
    else if (filter.parentId) q.where('parent_id', filter.parentId)
    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim()}%`
      q.where((sub) => {
        sub.whereILike('name', needle).orWhereILike('slug', needle)
      })
    }
    q.orderBy('sort_order', 'asc').orderBy('name', 'asc')

    const result = await paginateQuery(q, filter)
    const ids = result.items.map((c) => c.id)

    const [allParents, bizRows, childRows, linkRows] = await Promise.all([
      BusinessCategory.query().whereNull('deleted_at').select('id', 'name'),
      ids.length
        ? db
            .from('businesses')
            .whereIn('category_id', ids)
            .whereNull('deleted_at')
            .groupBy('category_id')
            .select('category_id')
            .count('* as total')
        : [],
      ids.length
        ? db
            .from('business_categories')
            .whereIn('parent_id', ids)
            .whereNull('deleted_at')
            .groupBy('parent_id')
            .select('parent_id')
            .count('* as total')
        : [],
      ids.length ? CategoryProfession.query().whereIn('category_id', ids) : [],
    ])

    const parentMap = new Map(allParents.map((p) => [p.id, p.name]))
    const bizCountMap = new Map(
      bizRows.map((r) => [r.category_id, Number(r.total ?? r.count ?? 0)])
    )
    const childCountMap = new Map(
      childRows.map((r) => [r.parent_id, Number(r.total ?? r.count ?? 0)])
    )
    const profMap = new Map<string, string[]>()
    for (const l of linkRows) {
      const list = profMap.get(l.categoryId) ?? []
      list.push(l.professionId)
      profMap.set(l.categoryId, list)
    }

    return {
      items: result.items.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        icon: c.icon,
        sortOrder: c.sortOrder,
        parentId: c.parentId ?? null,
        parentName: c.parentId ? (parentMap.get(c.parentId) ?? null) : null,
        isActive: Boolean(c.isActive),
        imageUrl: c.imageUrl ?? null,
        businessCount: bizCountMap.get(c.id) ?? 0,
        childrenCount: childCountMap.get(c.id) ?? 0,
        professionIds: profMap.get(c.id) ?? [],
        createdAt: c.createdAt.toISO(),
      })),
      meta: result.meta,
    }
  }

  async create(actorUserId: string, input: AdminCategoryInput, ctx?: AuditRequestContext) {
    const slug = input.slug.trim().toLowerCase()
    const exists = await BusinessCategory.query()
      .where('slug', slug)
      .whereNull('deleted_at')
      .first()
    if (exists) {
      throw AppException.conflict(
        'SLUG_IN_USE',
        'این شناسهٔ یکتا (slug) قبلاً ثبت شده است.',
        'slug'
      )
    }
    if (input.parentId) {
      const parent = await BusinessCategory.query()
        .where('id', input.parentId)
        .whereNull('deleted_at')
        .first()
      if (!parent) throw AppException.validation('دسته‌بندی والد یافت نشد.', 'parentId')
    }

    const cat = await db.transaction(async (trx) => {
      const created = await BusinessCategory.create(
        {
          id: newId(),
          slug,
          name: input.name.trim(),
          icon: input.icon?.trim() || 'sparkles',
          sortOrder: input.sortOrder ?? 0,
          parentId: input.parentId ?? null,
          isActive: input.isActive ?? true,
          imageUrl: input.imageUrl?.trim() || null,
          deletedAt: null,
        },
        { client: trx }
      )

      if (input.professionIds?.length) {
        for (const profId of [...new Set(input.professionIds)]) {
          await CategoryProfession.create(
            { id: newId(), categoryId: created.id, professionId: profId },
            { client: trx }
          )
        }
      }

      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.category.create',
          targetType: 'category',
          targetId: created.id,
          afterState: {
            slug: created.slug,
            name: created.name,
            parentId: created.parentId,
            isActive: created.isActive,
          },
          ...ctx,
        },
        trx
      )
      return created
    })

    return {
      id: cat.id,
      slug: cat.slug,
      name: cat.name,
      icon: cat.icon,
      sortOrder: cat.sortOrder,
      parentId: cat.parentId,
      isActive: cat.isActive,
      imageUrl: cat.imageUrl,
    }
  }

  async update(
    actorUserId: string,
    categoryId: string,
    input: Partial<AdminCategoryInput>,
    ctx?: AuditRequestContext
  ) {
    const cat = await BusinessCategory.query()
      .where('id', categoryId)
      .whereNull('deleted_at')
      .first()
    if (!cat) throw AppException.notFound('دسته‌بندی پیدا نشد.')

    if (input.parentId === cat.id) {
      throw AppException.validation('یک دسته‌بندی نمی‌تواند والد خودش باشد.', 'parentId')
    }
    if (input.parentId) {
      const parent = await BusinessCategory.query()
        .where('id', input.parentId)
        .whereNull('deleted_at')
        .first()
      if (!parent) throw AppException.validation('دسته‌بندی والد یافت نشد.', 'parentId')
    }
    if (input.slug !== undefined) {
      const slug = input.slug.trim().toLowerCase()
      const clash = await BusinessCategory.query()
        .where('slug', slug)
        .whereNot('id', cat.id)
        .whereNull('deleted_at')
        .first()
      if (clash) {
        throw AppException.conflict(
          'SLUG_IN_USE',
          'این شناسهٔ یکتا (slug) قبلاً ثبت شده است.',
          'slug'
        )
      }
      cat.slug = slug
    }

    const beforeState = {
      name: cat.name,
      slug: cat.slug,
      icon: cat.icon,
      sortOrder: cat.sortOrder,
      parentId: cat.parentId,
      isActive: cat.isActive,
      imageUrl: cat.imageUrl,
    }

    if (input.name !== undefined) cat.name = input.name.trim()
    if (input.icon !== undefined) cat.icon = input.icon.trim() || 'sparkles'
    if (input.sortOrder !== undefined) cat.sortOrder = input.sortOrder
    if (input.parentId !== undefined) cat.parentId = input.parentId
    if (input.isActive !== undefined) cat.isActive = input.isActive
    if (input.imageUrl !== undefined) cat.imageUrl = input.imageUrl?.trim() || null

    await db.transaction(async (trx) => {
      cat.useTransaction(trx)
      await cat.save()
      if (input.professionIds !== undefined) {
        await CategoryProfession.query({ client: trx }).where('category_id', cat.id).delete()
        for (const profId of [...new Set(input.professionIds)]) {
          await CategoryProfession.create(
            { id: newId(), categoryId: cat.id, professionId: profId },
            { client: trx }
          )
        }
      }
      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.category.update',
          targetType: 'category',
          targetId: cat.id,
          beforeState,
          afterState: {
            name: cat.name,
            slug: cat.slug,
            icon: cat.icon,
            sortOrder: cat.sortOrder,
            parentId: cat.parentId,
            isActive: cat.isActive,
            imageUrl: cat.imageUrl,
          },
          ...ctx,
        },
        trx
      )
    })

    return {
      id: cat.id,
      slug: cat.slug,
      name: cat.name,
      icon: cat.icon,
      sortOrder: cat.sortOrder,
      parentId: cat.parentId,
      isActive: cat.isActive,
      imageUrl: cat.imageUrl,
    }
  }

  async setStatus(
    actorUserId: string,
    categoryId: string,
    isActive: boolean,
    ctx?: AuditRequestContext
  ) {
    return this.update(actorUserId, categoryId, { isActive }, ctx)
  }

  async reorder(
    actorUserId: string,
    items: Array<{ id: string; sortOrder: number }>,
    ctx?: AuditRequestContext
  ) {
    await db.transaction(async (trx) => {
      for (const item of items) {
        await BusinessCategory.query({ client: trx })
          .where('id', item.id)
          .whereNull('deleted_at')
          .update({ sortOrder: item.sortOrder })
      }
      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.category.reorder',
          targetType: 'category',
          targetId: 'batch',
          payload: { count: items.length, items },
          ...ctx,
        },
        trx
      )
    })
    return { updated: items.length }
  }

  async softDelete(actorUserId: string, categoryId: string, ctx?: AuditRequestContext) {
    const cat = await BusinessCategory.query()
      .where('id', categoryId)
      .whereNull('deleted_at')
      .first()
    if (!cat) throw AppException.notFound('دسته‌بندی پیدا نشد.')

    const linkedBiz = await Business.query()
      .where('category_id', cat.id)
      .whereNull('deleted_at')
      .first()
    if (linkedBiz) {
      throw AppException.conflict(
        'CATEGORY_IN_USE',
        'کسب‌وکارهای فعالی به این دسته‌بندی متصل هستند و امکان حذف آن نیست.'
      )
    }

    const childCat = await BusinessCategory.query()
      .where('parent_id', cat.id)
      .whereNull('deleted_at')
      .first()
    if (childCat) {
      throw AppException.conflict(
        'CATEGORY_HAS_CHILDREN',
        'این دسته‌بندی دارای زیرمجموعهٔ فعال است و امکان حذف آن نیست.'
      )
    }

    const beforeState = { isActive: cat.isActive, deletedAt: null }
    cat.isActive = false
    cat.deletedAt = DateTime.now()
    await cat.save()

    await AuditLogger.record({
      actorUserId,
      action: 'admin.category.delete',
      targetType: 'category',
      targetId: cat.id,
      beforeState,
      afterState: { isActive: false, deletedAt: cat.deletedAt.toISO() },
      ...ctx,
    })

    return { deleted: true as const, id: cat.id }
  }
}
