import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { Session } from './models.js'
const derive = promisify(scrypt)
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
export const token = () => randomBytes(32).toString('hex')
export const digest = (value) => createHash('sha256').update(value).digest('hex')
export async function hashPassword(password) {
  const salt = token()
  const hash = await derive(password, salt, 64, options)
  return salt + '.' + hash.toString('hex')
}
export async function matches(password, stored) {
  const [salt, hex] = (stored || 'invalid.').split('.')
  const key = await derive(password, salt, 64, options)
  return Boolean(stored) && timingSafeEqual(key, Buffer.from(hex, 'hex'))
}
export const cookie = 'incidentflow_sid'
export const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
}
export async function signIn(req, res, user) {
  const value = token()
  const expiresAt = new Date(
    Math.min(Date.now() + 7 * 86400000, user.expiresAt?.getTime() ?? Infinity),
  )
  await Session.create({ digest: digest(value), user: user._id, expiresAt })
  if (req.cookies[cookie]) await Session.deleteOne({ digest: digest(req.cookies[cookie]) })
  res.cookie(cookie, value, { ...cookieOpts, expires: expiresAt })
  res.status(201).json({ name: user.name })
}
