import AppException from '#exceptions/app_exception'

interface WindowEntry {
  timestamps: number[]
}

/**
 * Lightweight sliding-window rate limiter for endpoints without dedicated DB
 * tables (e.g. `POST /auth/verify-otp` brute-force protection, avatar upload bursts,
 * client analytics ingestion).
 */
export class SlidingWindowLimiter {
  private readonly buckets = new Map<string, WindowEntry>()

  hit(key: string, maxRequests: number, windowMs: number, message: string): void {
    const now = Date.now()
    const cutoff = now - windowMs
    const entry = this.buckets.get(key) ?? { timestamps: [] }
    entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff)

    if (entry.timestamps.length >= maxRequests) {
      const oldest = entry.timestamps[0] ?? now
      const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
      this.buckets.set(key, entry)
      throw AppException.rateLimited(message, retryAfter)
    }

    entry.timestamps.push(now)
    this.buckets.set(key, entry)
  }

  clear(): void {
    this.buckets.clear()
  }
}

export const verifyOtpLimiter = new SlidingWindowLimiter()
export const avatarUploadLimiter = new SlidingWindowLimiter()
export const analyticsLimiter = new SlidingWindowLimiter()
