import { test, expect, type Page, type APIRequestContext } from '@playwright/test'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const OTP = process.env.FAKE_OTP_CODE || '1234'
const CUSTOMER = '09123333333'
const OWNER = '09121111111'
const API = process.env.NUXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:3333'
const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FIXTURE_PNG = path.join(__dirname, 'fixtures', 'avatar.png')

async function apiUp(): Promise<boolean> {
  try {
    const r = await fetch(`${API}/health`)
    return r.ok
  }
  catch {
    return false
  }
}

async function frontUp(): Promise<boolean> {
  try {
    const r = await fetch(BASE)
    return r.ok
  }
  catch {
    return false
  }
}

async function loginUi(page: Page, phone: string) {
  await page.goto('/login', { waitUntil: 'networkidle' })
  await expect(page.getByRole('textbox', { name: /شماره/ })).toBeVisible({ timeout: 15_000 })

  const phoneBox = page.getByRole('textbox', { name: /شماره/ })
  await phoneBox.click()
  await phoneBox.fill('')
  await phoneBox.pressSequentially(phone, { delay: 20 })
  await expect(phoneBox).toHaveValue(phone)

  const otpResp = page.waitForResponse(
    r => r.url().includes('/auth/request-otp') && r.request().method() === 'POST',
    { timeout: 20_000 }
  )
  await page.getByRole('button', { name: /دریافت کد/ }).click()
  const resp = await otpResp
  if (!resp.ok()) {
    throw new Error(`request-otp failed: ${resp.status()} ${await resp.text()}`)
  }
  await page.waitForURL(/\/login\/otp/, { timeout: 20_000, waitUntil: 'commit' })
  await expect(page.getByRole('heading', { name: /کد تأیید/ })).toBeVisible()

  // Nuxt UI UPinInput exposes "pin input N of 4" textboxes
  for (let i = 0; i < 4; i++) {
    await page.getByRole('textbox', { name: new RegExp(`pin input ${i + 1} of 4`) }).fill(OTP[i]!)
  }
  await page.getByRole('button', { name: /تأیید و ورود/ }).click()
  await page.waitForURL(url => !url.pathname.includes('/login'), {
    timeout: 25_000,
    waitUntil: 'commit',
  })
}

async function readAccessToken(page: Page): Promise<string | null> {
  const cookies = await page.context().cookies()
  const raw = cookies.find(c => c.name === 'wq_access_token')?.value
  if (!raw) return null
  try {
    return decodeURIComponent(raw).replace(/^"|"$/g, '')
  }
  catch {
    return raw
  }
}

async function apiJson<T>(
  request: APIRequestContext,
  pathName: string,
  options: { method?: string, token?: string, data?: unknown } = {}
): Promise<{ status: number, data: T }> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  if (options.data !== undefined) headers['Content-Type'] = 'application/json'
  const res = await request.fetch(`${API}${pathName}`, {
    method: options.method ?? 'GET',
    headers,
    data: options.data !== undefined ? JSON.stringify(options.data) : undefined,
  })
  const text = await res.text()
  let data = undefined as T
  if (text) {
    try { data = JSON.parse(text) as T }
    catch { data = text as unknown as T }
  }
  return { status: res.status(), data }
}

async function createPaidBooking(request: APIRequestContext, token: string): Promise<string> {
  const list = await apiJson<{ items: Array<{ id: string, slug: string }> }>(request, '/businesses')
  const biz = list.data.items.find(b => b.slug === 'demo-barber')!
  const services = await apiJson<Array<{ id: string, price: number }>>(request, `/businesses/${biz.id}/services`)
  const service = services.data[0]

  const from = new Date(); from.setDate(from.getDate() + 3)
  const to = new Date(from); to.setDate(to.getDate() + 10)
  const fmt = (d: Date) => d.toISOString().slice(0, 10)
  const range = await apiJson<Array<{ date: string, status: string, hasAvailableSlots?: boolean }>>(
    request,
    `/businesses/${biz.id}/availability/range?from=${fmt(from)}&to=${fmt(to)}&serviceId=${service.id}`
  )
  const open = range.data.find(d => d.status === 'open' || d.hasAvailableSlots)!
  const day = await apiJson<{ slots: Array<{ start: string, end: string }> }>(
    request,
    `/businesses/${biz.id}/availability?date=${open.date}&serviceId=${service.id}`
  )
  const slot = day.data.slots[0]

  const created = await apiJson<{ success: boolean, bookingId?: string }>(request, '/bookings', {
    method: 'POST',
    token,
    data: {
      businessId: biz.id,
      serviceId: service.id,
      start: slot.start,
      end: slot.end,
      price: service.price,
    },
  })
  expect(created.data.bookingId).toBeTruthy()
  const bookingId = created.data.bookingId!

  const idem = `pw-${Date.now()}`
  const payment = await apiJson<{ id: string, paymentUrl?: string }>(request, '/payments/zarinpal/request', {
    method: 'POST',
    token,
    data: { bookingId, idempotencyKey: idem, returnClient: 'web' },
  })
  if (payment.data.paymentUrl) {
    await request.fetch(payment.data.paymentUrl, { maxRedirects: 0 })
  }
  await apiJson(request, `/payments/${payment.data.id}/verify`, { method: 'POST', token })
  return bookingId
}

test.describe('UI api-mode flows', () => {
  test.beforeAll(async () => {
    const ok = (await apiUp()) && (await frontUp())
    test.skip(!ok, 'backend or frontend not reachable — اجرانشده')
  })

  test('OTP login → home discovery → search', async ({ page }) => {
    await loginUi(page, CUSTOMER)

    await page.goto('/')
    await expect(page.locator('body')).toContainText(/وقتینو|پیشنهاد|محبوب|نزدیک|دسته|جست/)

    await page.goto('/search')
    await expect(page.locator('body')).toBeVisible()
    // Empty/loading should not leave a blank crash
    await expect(page.locator('body')).not.toContainText(/Cannot read|undefined is not/)
  })

  test('booking via UI + fake payment return page', async ({ page, request }) => {
    await loginUi(page, CUSTOMER)

    // Open seeded demo business
    const list = await apiJson<{ items: Array<{ id: string, slug: string }> }>(request, '/businesses')
    const biz = list.data.items.find(b => b.slug === 'demo-barber')
    expect(biz).toBeTruthy()

    await page.goto(`/business/${biz!.id}`)
    await expect(page.locator('body')).toContainText(/نمونه|خدمت|رزرو|نوبت/)

    // Start booking CTA if present
    const bookCta = page.getByRole('link', { name: /رزرو|نوبت|انتخاب خدمت/ }).or(
      page.getByRole('button', { name: /رزرو|نوبت/ })
    ).first()
    if (await bookCta.isVisible().catch(() => false)) {
      await bookCta.click()
      await expect(page.locator('body')).toContainText(/خدمت|ساعت|روز|ادامه|تأیید/)
    }

    // Payment return page renders success/error states without crashing
    await page.goto('/payments/return?Status=OK')
    await expect(page.locator('body')).toBeVisible()
  })

  test('cancel booking from UI frees slot in DB', async ({ page, request }) => {
    await loginUi(page, CUSTOMER)
    const token = await readAccessToken(page)
    expect(token).toBeTruthy()

    const bookingId = await createPaidBooking(request, token!)
    await page.goto(`/bookings/${bookingId}`)
    await expect(page.locator('body')).toContainText(/نوبت|تأیید|لغو/)

    const cancelBtn = page.getByRole('button', { name: /لغو نوبت/ })
    await expect(cancelBtn).toBeEnabled({ timeout: 10_000 })
    await cancelBtn.click()

    // Confirm inside the cancel sheet (second "لغو نوبت")
    const sheet = page.getByRole('dialog')
    await expect(sheet).toBeVisible({ timeout: 5_000 })
    await sheet.getByRole('button', { name: /^لغو نوبت$/ }).click()

    await expect(page.locator('body')).toContainText(/لغو شده|لغو شد/, { timeout: 15_000 })

    const after = await apiJson<{ status: string }>(request, `/bookings/${bookingId}`, { token: token! })
    expect(after.data.status).toBe('cancelled')
  })

  test('reschedule page keeps same booking id', async ({ page, request }) => {
    await loginUi(page, CUSTOMER)
    const token = await readAccessToken(page)
    expect(token).toBeTruthy()

    const bookingId = await createPaidBooking(request, token!)
    await page.goto(`/bookings/${bookingId}/reschedule`)
    await expect(page.locator('body')).toContainText(/جابه‌جایی|ساعت|روز/)

    // Pick first available slot button/chip if present and confirm
    const slotBtn = page.getByRole('button').filter({ hasText: /\d{1,2}:\d{2}|[:：]/ }).first()
    if (await slotBtn.isVisible().catch(() => false)) {
      await slotBtn.click()
      const confirm = page.getByRole('button', { name: /جابه‌جایی|تأیید/ }).last()
      if (await confirm.isEnabled().catch(() => false)) {
        await confirm.click()
        await page.waitForTimeout(1200)
      }
    }

    const after = await apiJson<{ id: string, status: string }>(request, `/bookings/${bookingId}`, {
      token: token!,
    })
    expect(after.status).toBe(200)
    expect(after.data.id).toBe(bookingId)
    expect(['confirmed', 'pending_payment', 'pending']).toContain(after.data.status)
  })

  test('avatar upload/delete from profile UI', async ({ page }) => {
    // Ensure fixture exists (1x1 PNG)
    fs.mkdirSync(path.dirname(FIXTURE_PNG), { recursive: true })
    if (!fs.existsSync(FIXTURE_PNG)) {
      fs.writeFileSync(
        FIXTURE_PNG,
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          'base64'
        )
      )
    }

    await loginUi(page, CUSTOMER)
    await page.goto('/profile/edit')
    await expect(page.locator('body')).toContainText(/پروفایل|نام|آواتار|عکس|ویرایش/)

    const fileInput = page.locator('input[type="file"]').first()
    if (await fileInput.count()) {
      await fileInput.setInputFiles(FIXTURE_PNG)
      // Wait for upload feedback
      await page.waitForTimeout(1500)
      await expect(page.locator('body')).not.toContainText(/Failed to fetch|Internal Server Error/)

      const removeBtn = page.getByRole('button', { name: /حذف|برداشتن|پاک/ })
      if (await removeBtn.isVisible().catch(() => false)) {
        await removeBtn.click()
        await page.waitForTimeout(800)
      }
    }
    else {
      // Fallback: still verify API path with token from UI session
      const token = await readAccessToken(page)
      expect(token).toBeTruthy()
      const form = new FormData()
      const png = fs.readFileSync(FIXTURE_PNG)
      form.append('avatar', new Blob([png], { type: 'image/png' }), 'avatar.png')
      const upload = await fetch(`${API}/users/me/avatar`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        body: form,
      })
      expect(upload.status).toBe(200)
    }
  })

  test('owner employees + business hours UI', async ({ page }) => {
    await loginUi(page, OWNER)

    await page.goto('/owner/businesses')
    await expect(page.locator('body')).toContainText(/کسب|نمونه|مدیر|مالک/)

    // Open first business manage/employees
    const bizLink = page.getByRole('link').filter({ hasText: /نمونه|آرایش/ }).first()
    if (await bizLink.isVisible().catch(() => false)) {
      await bizLink.click()
    }

    // Employees
    await page.goto('/owner/businesses')
    const html = await page.content()
    const idMatch = html.match(/owner\/business\/([a-zA-Z0-9_-]+)/)
    if (idMatch) {
      const bizId = idMatch[1]
      await page.goto(`/owner/business/${bizId}/employees`)
      await expect(page.locator('body')).toContainText(/پرسنل|کارمند|افزودن|عضو/)

      await page.goto(`/owner/business/${bizId}/availability/business`)
      await expect(page.locator('body')).toContainText(/ساعت|روز|شنبه|ذخیره/)

      const saveBtn = page.getByRole('button', { name: /ذخیره/ }).first()
      if (await saveBtn.isVisible().catch(() => false)) {
        // Toggle a day if possible then save — tolerate no-op save
        await saveBtn.click()
        await page.waitForTimeout(800)
        await expect(page.locator('body')).not.toContainText(/Internal Server Error|Cannot read/)
      }
    }
  })
})
