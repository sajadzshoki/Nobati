import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

export default class SecurityHeadersMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    await next()

    response.header('X-Content-Type-Options', 'nosniff')
    response.header('Referrer-Policy', 'strict-origin-when-cross-origin')
    response.header('X-Frame-Options', 'DENY')
    response.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)')

    const contentType = String(response.getHeader('content-type') || '')
    const isHtml =
      contentType.includes('text/html') || request.url().startsWith('/payments/zarinpal/')
    if (isHtml) {
      response.header(
        'Content-Security-Policy',
        "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'"
      )
    } else {
      response.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    }
  }
}
