'use strict'

/*
 * D' UNA — Worklet P2P (idea Keet/Holepunch), corre dentro de Bare
 * embebido en Android (bare-kit 2.5.5). Ver docs/KEET-P2P.md.
 *
 * Protocolo con el puente Java (DunaP2PPlugin), JSON por línea sobre
 * BareKit.IPC:
 *   Java -> worklet: {cmd:'start', topicHex, reports:[json,...]}
 *                    {cmd:'publish', payload: json}
 *                    {cmd:'stop'}
 *   worklet -> Java: {event:'ready'}
 *                    {event:'peers', peers:N}
 *                    {event:'report', payload: json}
 *                    {event:'error', message}
 *
 * Protocolo entre pasajeros (Hyperswarm, cifrado por Noise): JSON por
 * línea, un reporte firmado por línea (<= 1 KB, ver p2pReports.ts).
 * Al conectar con un par se le envían los reportes vigentes que este
 * teléfono guarda (store-and-forward); los recibidos se reenvían a los
 * demás pares una sola vez (dedupe por id) y caducan a los 45 min.
 * La verificación de firma/anti-spam vive en la app (p2pReports.ts);
 * aquí solo se limita tamaño, forma mínima y caducidad.
 */

const MAX_LINE = 4096 // un reporte firmado mide ~328 B; 4 KB es techo duro
const MAX_STORE = 200

function createNode (opts) {
  const Hyperswarm = opts.Hyperswarm
  const send = opts.send // (obj) => void, hacia Java
  const now = opts.now || Date.now

  let swarm = null
  let topicHex = null
  const store = new Map() // id -> {payload, exp}
  const connections = new Set()

  function prune () {
    const t = now()
    for (const [id, r] of store) if (r.exp <= t) store.delete(id)
  }

  function parseReport (payload) {
    if (typeof payload !== 'string' || payload.length > MAX_LINE) return null
    try {
      const r = JSON.parse(payload)
      if (!r || r.v !== 1 || typeof r.id !== 'string' || typeof r.exp !== 'number') return null
      if (r.exp <= now()) return null
      return r
    } catch {
      return null
    }
  }

  // Guarda si es nuevo y vigente. Devuelve true si era nuevo.
  function remember (payload) {
    const r = parseReport(payload)
    if (!r) return false
    prune()
    if (store.has(r.id)) return false
    if (store.size >= MAX_STORE) {
      const oldest = store.keys().next().value
      store.delete(oldest)
    }
    store.set(r.id, { payload, exp: r.exp })
    return true
  }

  function broadcast (payload, except) {
    const line = payload + '\n'
    for (const conn of connections) {
      if (conn === except) continue
      try { conn.write(line) } catch { /* par caído: se limpia en close */ }
    }
  }

  function emitPeers () {
    send({ event: 'peers', peers: connections.size })
  }

  async function start (nextTopicHex, reports) {
    await stop()
    topicHex = nextTopicHex
    store.clear()
    for (const payload of reports || []) remember(payload)

    swarm = new Hyperswarm()
    swarm.on('connection', (conn) => {
      connections.add(conn)
      emitPeers()
      let buffer = ''
      conn.on('data', (data) => {
        buffer += data.toString()
        if (buffer.length > MAX_LINE * 4) { buffer = ''; return }
        let idx
        while ((idx = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, idx)
          buffer = buffer.slice(idx + 1)
          if (!line) continue
          if (remember(line)) {
            send({ event: 'report', payload: line })
            broadcast(line, conn) // relay a los demás, una sola vez
          }
        }
      })
      const drop = () => { connections.delete(conn); emitPeers() }
      conn.on('close', drop)
      conn.on('error', drop)
      // Store-and-forward: al recién llegado, todo lo vigente.
      prune()
      for (const r of store.values()) {
        try { conn.write(r.payload + '\n') } catch { /* idem */ }
      }
    })

    const topic = Buffer.from(topicHex, 'hex')
    const discovery = swarm.join(topic, { server: true, client: true })
    await discovery.flushed()
    send({ event: 'ready' })
    emitPeers()
  }

  function publish (payload) {
    if (remember(payload)) broadcast(payload, null)
  }

  async function stop () {
    if (!swarm) return
    const s = swarm
    swarm = null
    connections.clear()
    try { await s.destroy() } catch { /* apagar nunca debe romper */ }
    emitPeers()
  }

  async function handle (msg) {
    try {
      if (msg.cmd === 'start') await start(msg.topicHex, msg.reports)
      else if (msg.cmd === 'publish') publish(msg.payload)
      else if (msg.cmd === 'stop') await stop()
    } catch (err) {
      send({ event: 'error', message: String(err && err.message || err) })
    }
  }

  return { handle, start, publish, stop, _store: store, _connections: connections }
}

// Arranque real dentro de Bare: BareKit.IPC es el canal con Java.
// BLINDAJE 2026-12-08: TODO el arranque va en try/catch. Una excepción
// sin atrapar dentro de un worklet Bare aborta el proceso entero
// (la app "se abre y se cierra"); aquí cualquier fallo se reporta a
// Java como {event:'error'} y D' UNA sigue viva sin red de pasajeros.
if (typeof BareKit !== 'undefined' && BareKit.IPC) {
  const sendError = (err) => {
    try {
      BareKit.IPC.write(JSON.stringify({
        event: 'error',
        message: String((err && err.message) || err)
      }) + '\n')
    } catch { /* ni el canal responde: no hay más que hacer */ }
  }
  try {
    process.on('uncaughtException', sendError)
    process.on('unhandledRejection', sendError)
  } catch { /* sin process: sigue el try principal */ }
  try {
    const Hyperswarm = require('hyperswarm')
    const node = createNode({
      Hyperswarm,
      send: (obj) => BareKit.IPC.write(JSON.stringify(obj) + '\n')
    })
    let buffer = ''
    BareKit.IPC.on('data', (data) => {
      try {
        buffer += data.toString()
        let idx
        while ((idx = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, idx)
          buffer = buffer.slice(idx + 1)
          if (!line) continue
          try { node.handle(JSON.parse(line)) } catch { /* mensaje inválido */ }
        }
      } catch (err) {
        sendError(err)
      }
    })
  } catch (err) {
    sendError(err)
  }
}

module.exports = { createNode }
