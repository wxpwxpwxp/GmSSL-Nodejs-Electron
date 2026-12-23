import { app } from 'electron'
import log from 'electron-log'
import gmssl from '@lxrwwxp/gmssl-nodejs-https'
import { readFile } from 'fs/promises'
import { join } from 'path'

const { axios } = gmssl
const caDirectory = app.isPackaged
  ? join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'gmssl-root-ca')
  : join(app.getAppPath(), 'resources', 'gmssl-root-ca')
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'content-encoding',
  'content-length',
  'keep-alive',
  'transfer-encoding',
  'upgrade'
])
const SENSITIVE_HEADER = /authorization|cookie|token|secret|api[-_]?key/i
let nextRequestId = 0

function safeUrl(url) {
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return '[invalid URL]'
  }
  if (parsed.search) {
    parsed.search = `?${Array.from(parsed.searchParams.keys())
      .map((key) => `${encodeURIComponent(key)}=[redacted]`)
      .join('&')}`
  }
  return parsed.href
}

function safeHeaders(headers) {
  return Object.fromEntries(
    Object.entries(headers || {}).map(([name, value]) => [
      name,
      SENSITIVE_HEADER.test(name) ? '[redacted]' : value
    ])
  )
}

async function getRequestBody(uploadData, session) {
  if (!uploadData || uploadData.length === 0) return undefined

  const chunks = []
  for (const item of uploadData) {
    if (item.bytes !== undefined) {
      chunks.push(Buffer.from(item.bytes))
    } else if (item.file) {
      chunks.push(await readFile(item.file))
    } else if (item.blobUUID) {
      chunks.push(await session.getBlobData(item.blobUUID))
    } else {
      throw new Error('GMSSL page proxy encountered an unsupported upload body')
    }
  }
  return Buffer.concat(chunks)
}

export function registerGmsslProtocol(protocol, session) {
  const webRequest = session.webRequest
  protocol.registerBufferProtocol('gmssl', async (request, callback) => {
    const requestId = ++nextRequestId
    const startedAt = Date.now()
    let upstreamUrl
    try {
      const requestUrl = new URL(request.url)
      if (
        requestUrl.protocol !== 'gmssl:' ||
        !requestUrl.hostname ||
        requestUrl.username ||
        requestUrl.password
      ) {
        throw new Error('Invalid GMSSL page URL')
      }

      upstreamUrl = new URL(requestUrl.href.replace(/^gmssl:/, 'https:'))
      const requestBody = await getRequestBody(request.uploadData, session)
      log.debug(`[GMSSL:${requestId}] Request started`, {
        method: request.method,
        url: safeUrl(upstreamUrl.href),
        profile: 'tlcp',
        headers: safeHeaders(request.headers),
        bodyBytes: requestBody ? requestBody.length : 0
      })
      const response = await axios.request({
        url: upstreamUrl.toString(),
        method: request.method.toLowerCase(),
        data: requestBody,
        headers: request.headers,
        profile: 'tlcp',
        caDirectory,
        responseType: 'arraybuffer',
        validateStatus: () => true
      })

      const headers = {}
      for (const [name, value] of Object.entries(response.headers)) {
        if (!HOP_BY_HOP_HEADERS.has(name.toLowerCase())) {
          headers[name] = Array.isArray(value) ? value : String(value)
        }
      }

      const body = Buffer.from(response.data)
      headers['content-length'] = String(body.length)
      log.debug(`[GMSSL:${requestId}] Response received`, {
        status: response.status,
        statusText: response.statusText,
        protocol: response.protocol,
        cipherSuite: response.cipherSuite,
        connectionReused: response.connectionReused,
        connectionId: response.connectionId,
        connectionPool: response.connectionPool,
        headers: safeHeaders(response.headers),
        bodyBytes: body.length,
        durationMs: Date.now() - startedAt
      })
      callback({ statusCode: response.status, headers, data: body })
    } catch (error) {
      log.error(`[GMSSL:${requestId}] Request failed`, {
        method: request.method,
        url: safeUrl(upstreamUrl ? upstreamUrl.href : request.url),
        durationMs: Date.now() - startedAt,
        error
      })
      callback({ error: -2 })
    }
  })

  webRequest.onBeforeRequest({ urls: ['https://*/*'] }, (details, callback) => {
    log.debug('[GMSSL] Redirecting HTTPS request to TLCP handler', {
      method: details.method,
      url: safeUrl(details.url),
      resourceType: details.resourceType
    })
    callback({ redirectURL: details.url.replace(/^https:/i, 'gmssl:') })
  })
}
