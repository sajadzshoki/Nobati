import type { HttpContext } from '@adonisjs/core/http'
import FavoriteService from '#services/favorites/favorite_service'

export default class FavoritesController {
  async mine({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new FavoriteService().listMine(user.id))
  }

  /** GET /favorites/:businessId — raw boolean, so cards can prime state cheaply. */
  async isSaved({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new FavoriteService().isSaved(user.id, params.businessId))
  }

  /** POST /favorites/:businessId — add (idempotent), returns `true`. */
  async add({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new FavoriteService().add(user.id, params.businessId))
  }

  /** DELETE /favorites/:businessId — remove (idempotent), returns `false`. */
  async remove({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new FavoriteService().remove(user.id, params.businessId))
  }

  /** POST /favorites/:businessId/toggle — convenience: returns the new state. */
  async toggle({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new FavoriteService().toggle(user.id, params.businessId))
  }
}
