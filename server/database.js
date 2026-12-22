import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

let local
export async function connect({ uri = process.env.MONGODB_URI, ephemeral = false } = {}) {
  if (ephemeral || !uri) {
    if (!ephemeral && process.env.NODE_ENV === 'production')
      throw Error('Set MONGODB_URI in production')
    const dbPath = ephemeral ? undefined : resolve('.data/mongodb')
    if (dbPath) await mkdir(dbPath, { recursive: true })
    local = await MongoMemoryServer.create({
      binary: { version: process.env.MONGOMS_VERSION || '8.0.12' },
      instance: { dbPath, storageEngine: 'wiredTiger', ip: '127.0.0.1' },
    })
    // Windows can terminate a standalone mongod before buffered writes reach disk.
    uri = local.getUri('incidentflow') + (ephemeral ? '' : '?journal=true')
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 })
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()))
}

export async function disconnect() {
  await mongoose.disconnect()
  if (local) await local.stop({ doCleanup: true, force: false })
  local = undefined
}
