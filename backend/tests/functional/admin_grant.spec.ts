import { test } from '@japa/runner'

test.group('Admin login & admin-access endpoint', () => {
  test('POST /admin/users/admin-access rejects unauthenticated requests with 401', async ({
    client,
  }) => {
    const res = await client.post('/admin/users/admin-access').json({
      phone: '09129998877',
      adminRole: 'super_admin',
    })
    res.assertStatus(401)
  })
})
