import 'dotenv/config'
import { connect, disconnect } from './database.js'
import { createApp } from './app.js'
const port = Number(process.env.PORT || 4000)
const host = process.env.HOST || '127.0.0.1'
const ephemeral = process.env.NODE_ENV === 'test'
try {
  await connect({ ephemeral })
  const server = createApp().listen(port, host, () =>
    console.log('IncidentFlow available at http://' + host + ':' + port),
  )
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, async () => {
      server.close(async () => {
        await disconnect()
        process.exit(0)
      })
    })
} catch (error) {
  console.error('Startup failed:', error.message)
  await disconnect()
  process.exitCode = 1
}
