// Deterministic .tgz: files sorted by name, ustar headers with mtime 0, uid/gid 0, mode 0644, no directories,
// gzip with mtime 0 and OS byte 255 (zlib would otherwise stamp the build machine's OS).
import { gzipSync, constants } from "node:zlib";

function header(name, size) {
  const h = Buffer.alloc(512, 0);
  if (Buffer.byteLength(name) > 100) throw new Error(`path too long for ustar: ${name}`);
  h.write(name, 0, "utf8");
  h.write("0000644\0", 100); // mode
  h.write("0000000\0", 108); // uid
  h.write("0000000\0", 116); // gid
  h.write(size.toString(8).padStart(11, "0") + "\0", 124);
  h.write("00000000000\0", 136); // mtime
  h.write("        ", 148); // checksum placeholder
  h.write("0", 156); // regular file
  h.write("ustar\0", 257);
  h.write("00", 263);
  let sum = 0;
  for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, "0") + "\0 ", 148);
  return h;
}

/** files: [{name, data: Buffer}] → gzip Buffer */
export function tgz(files) {
  const parts = [];
  for (const f of [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    parts.push(header(f.name, f.data.length), f.data);
    const pad = (512 - (f.data.length % 512)) % 512;
    if (pad) parts.push(Buffer.alloc(pad, 0));
  }
  parts.push(Buffer.alloc(1024, 0));
  const gz = gzipSync(Buffer.concat(parts), { level: 9, strategy: constants.Z_DEFAULT_STRATEGY });
  gz[4] = gz[5] = gz[6] = gz[7] = 0; // mtime
  gz[9] = 255; // OS: unknown
  return gz;
}

/** Reads back what `tgz` wrote (tests and `verify`): [{name, data}]. Only plain ustar regular files. */
export async function untgz(buf) {
  const { gunzipSync } = await import("node:zlib");
  const tar = gunzipSync(buf);
  const out = [];
  for (let off = 0; off + 512 <= tar.length;) {
    const h = tar.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const name = h.subarray(0, 100).toString("utf8").replace(/\0.*$/s, "");
    const size = parseInt(h.subarray(124, 136).toString().replace(/\0.*$/s, "").trim(), 8);
    const type = String.fromCharCode(h[156]);
    if (type !== "0") throw new Error(`unexpected entry type ${type} for ${name}`);
    out.push({ name, data: Buffer.from(tar.subarray(off + 512, off + 512 + size)) });
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
