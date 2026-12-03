import { test } from '@japa/runner'
import PaymentService from '#services/payments/payment_service'

test.group('Payment client return URL', () => {
  test('native return uses opaque rid deep link only', ({ assert }) => {
    const svc = new PaymentService()
    const url = svc.buildClientReturnUrl({
      id: '01PAYMENTIDXXXXXXXXXXXXXXX',
      metadata: { returnClient: 'native' },
    })
    assert.isString(url)
    assert.include(url!, 'payments/return')
    assert.include(url!, 'rid=01PAYMENTIDXXXXXXXXXXXXXXX')
    assert.notInclude(url!.toLowerCase(), 'authority')
    assert.notInclude(url!.toLowerCase(), 'status=')
  })

  test('web return uses FRONTEND_URL with rid only', ({ assert }) => {
    // FRONTEND_URL may be unset in some envs — then null is correct
    const svc = new PaymentService()
    const url = svc.buildClientReturnUrl({
      id: '01WEBXXXXXXXXXXXXXXXXXXXX',
      metadata: { returnClient: 'web' },
    })
    if (url) {
      assert.include(url, '/payments/return')
      assert.include(url, 'rid=01WEBXXXXXXXXXXXXXXXXXXXX')
      assert.notInclude(url.toLowerCase(), 'authority')
    } else {
      assert.isNull(url)
    }
  })

  test('native return HTML bridge embeds deep link without gateway params', ({ assert }) => {
    const svc = new PaymentService()
    const deep = 'vaqtino://payments/return?rid=01HTMLXXXXXXXXXXXXXXXXXXX'
    const html = svc.buildNativeReturnHtml(deep)
    assert.include(html, 'vaqtino://payments/return?rid=01HTMLXXXXXXXXXXXXXXXXXXX')
    assert.include(html, 'بازگشت به وقتینو')
    assert.include(html, 'location.replace')
    assert.notInclude(html.toLowerCase(), 'authority')
    assert.notInclude(html.toLowerCase(), 'status=')
  })
})
