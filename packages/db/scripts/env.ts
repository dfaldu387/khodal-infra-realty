import path from 'node:path'
import { config } from 'dotenv'

/** The web app's env file is the single source of settings. */
export const WEB_DIR = path.resolve(__dirname, '../../../apps/web')
export const ENV_FILE = path.join(WEB_DIR, '.env.local')

config({ path: ENV_FILE, quiet: true })
