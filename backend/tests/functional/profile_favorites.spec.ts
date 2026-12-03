import { test } from '@japa/runner'
import { isDatabaseAvailable } from '#tests/helpers/db'
import { getFakeSmsProvider } from '#services/sms/sms_factory'
import AuthService from '#services/auth/auth_service'
import FavoriteService from '#services/favorites/favorite_service'
import ProfileService from '#services/users/profile_service'
import User from '#models/user'
import BusinessCategory from '#models/business_category'
import Business from '#models/business'
import { newId } from '#utils/id'
import OtpChallenge from '#models/otp_challenge'

const skipWithoutDb = async () => !(await isDatabaseAvailable())

async function login(phone: string) {
  getFakeSmsProvider().clear()
  await OtpChallenge.query().where('phone', phone).delete()
  const auth = new AuthService()
  const requested = await auth.requestOtp(phone, null)
  const code = getFakeSmsProvider().lastCodeFor(phone)!
  return auth.verifyOtp(phone, code, requested.requestId)
}

test.group('Profile + favorites', (group) => {
  group.tap((t) => t.skip(skipWithoutDb, 'PostgreSQL unavailable — test not executed'))

  test('update profile and toggle favorite', async ({ assert }) => {
    const session = await login('09120003001')
    const user = await User.findOrFail(session.user.id)
    const profile = new ProfileService()
    const updated = await profile.updateProfile(user, {
      firstName: 'علی',
      lastName: 'رضایی',
    })
    assert.equal(updated.user.firstName, 'علی')
    assert.isTrue(updated.avatarPersisted)

    let category = await BusinessCategory.findBy('slug', 'fav-cat')
    if (!category) {
      category = await BusinessCategory.create({
        id: newId(),
        slug: 'fav-cat',
        name: 'علاقه',
        icon: 'heart',
        sortOrder: 50,
      })
    }
    const business = await Business.create({
      id: newId(),
      slug: `fav-${newId().toLowerCase()}`,
      name: 'نشان‌شده',
      categoryId: category.id,
      description: 'تست',
      phone: null,
      city: 'تهران',
      district: 'مرکز',
      street: null,
      geoLat: null,
      geoLng: null,
      coverImageUrl: null,
      logoUrl: null,
      gallery: [],
      ratingAverage: '0',
      ratingCount: 0,
      isVerified: false,
      status: 'active',
      ownerUserId: user.id,
      timezone: 'Asia/Tehran',
      concurrentCapacity: 1,
      paymentMode: 'online_zarinpal',
      cancelMinMinutesBeforeStart: null,
      isFeatured: false,
      isPopular: false,
      deletedAt: null,
    })

    const favorites = new FavoriteService()
    assert.isFalse(await favorites.isSaved(session.user.id, business.id))
    assert.isTrue(await favorites.toggle(session.user.id, business.id))
    assert.isTrue(await favorites.isSaved(session.user.id, business.id))
    assert.isFalse(await favorites.toggle(session.user.id, business.id))
    const list = await favorites.listMine(session.user.id)
    assert.lengthOf(list, 0)
  })
})
