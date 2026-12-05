/**
 * Dependency-free streaming ZIP writer (store method).
 *
 * Exports are generated table by table, so a full backup never has to sit in
 * memory. Each entry streams its own chunks and is followed by a data
 * descriptor, which lets us write the local header before knowing the CRC/size.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(crc: number, chunk: Uint8Array): number {
  let c = crc ^ 0xffffffff
  for (let i = 0; i < chunk.length; i++) c = CRC_TABLE[(c ^ chunk[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function dosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear())
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2)
  const day = (year - 1980) << 9 | (date.getMonth() + 1) << 5 | date.getDate()
  return { time, date: day }
}

function u16(value: number) {
  return new Uint8Array([value & 0xff, (value >>> 8) & 0xff])
}

function u32(value: number) {
  return new Uint8Array([value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff])
}

function concat(parts: Uint8Array[]) {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

export type ZipEntry = {
  name: string
  chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array>
}

type CentralRecord = {
  name: Uint8Array
  crc: number
  size: number
  offset: number
  time: number
  date: number
}

export function zipStream(entries: AsyncIterable<ZipEntry> | Iterable<ZipEntry>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const central: CentralRecord[] = []
  let offset = 0

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const entry of entries as AsyncIterable<ZipEntry>) {
          const name = encoder.encode(entry.name)
          const stamp = dosDateTime()
          const header = concat([
            u32(0x04034b50),
            u16(20), // version needed
            u16(0x0808), // UTF-8 + data descriptor
            u16(0), // store
            u16(stamp.time),
            u16(stamp.date),
            u32(0), u32(0), u32(0),
            u16(name.length),
            u16(0),
            name,
          ])
          const record: CentralRecord = { name, crc: 0, size: 0, offset, time: stamp.time, date: stamp.date }
          controller.enqueue(header)
          offset += header.length

          let crc = 0
          let size = 0
          for await (const chunk of entry.chunks as AsyncIterable<Uint8Array>) {
            if (!chunk.length) continue
            crc = crc32(crc, chunk)
            size += chunk.length
            offset += chunk.length
            controller.enqueue(chunk)
          }

          const descriptor = concat([u32(0x08074b50), u32(crc), u32(size), u32(size)])
          controller.enqueue(descriptor)
          offset += descriptor.length
          record.crc = crc
          record.size = size
          central.push(record)
        }

        const centralStart = offset
        let centralSize = 0
        for (const record of central) {
          const header = concat([
            u32(0x02014b50),
            u16(20), u16(20),
            u16(0x0808), u16(0),
            u16(record.time), u16(record.date),
            u32(record.crc), u32(record.size), u32(record.size),
            u16(record.name.length), u16(0), u16(0),
            u16(0), u16(0), u32(0),
            u32(record.offset),
            record.name,
          ])
          controller.enqueue(header)
          centralSize += header.length
        }

        controller.enqueue(concat([
          u32(0x06054b50),
          u16(0), u16(0),
          u16(central.length), u16(central.length),
          u32(centralSize), u32(centralStart),
          u16(0),
        ]))
        controller.close()
      } catch (error) {
        controller.error(error)
      }
    },
  })
}

export function stringChunks(value: string): AsyncIterable<Uint8Array> {
  return (async function* () {
    yield new TextEncoder().encode(value)
  })()
}
