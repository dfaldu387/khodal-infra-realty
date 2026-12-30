import 'server-only'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

/**
 * Payment receipts on local disk, filed as
 *   <UPLOAD_DIR>/receipts/<organization_id>/<file>
 * and only ever served through /api/receipts, which checks the tenant.
 */
export const RECEIPT_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

const FILE_NAME = /^[0-9a-f-]{36}\.(png|jpg|webp|pdf)$/

function orgDir(organizationId: string) {
  const root = process.env.UPLOAD_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), 'uploads')
  return path.join(root, 'receipts', organizationId)
}

export async function saveReceipt(organizationId: string, file: File): Promise<string> {
  const ext = RECEIPT_TYPES[file.type]
  if (!ext) throw new Error('Unsupported file type')

  const name = `${randomUUID()}.${ext}`
  await mkdir(orgDir(organizationId), { recursive: true })
  await writeFile(path.join(orgDir(organizationId), name), Buffer.from(await file.arrayBuffer()), { flag: 'wx' })
  return `/api/receipts/${name}`
}

export async function readReceipt(organizationId: string, name: string) {
  const ext = FILE_NAME.exec(name)?.[1]
  if (!ext) return null
  const type = Object.keys(RECEIPT_TYPES).find((t) => RECEIPT_TYPES[t] === ext)!
  try {
    return { type, body: await readFile(path.join(orgDir(organizationId), name)) }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw err
  }
}
