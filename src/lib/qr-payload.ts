// The text inside a Wi-Fi QR code, and a file name to suggest for any code.

/** `\ ; , : "` mean something in a Wi-Fi code, so in a name or password they need a backslash. */
const escapeWifi = (value: string) => value.replace(/[\\;,:"]/g, '\\$&')

export function wifiPayload(ssid: string, password: string, encryption: string): string {
  return `WIFI:T:${encryption};S:${escapeWifi(ssid)};P:${escapeWifi(password)};;`
}

/** A file name, without an extension, made from the start of a code's content. */
export function suggestedName(content: string): string {
  const name = content
    .replace(/^https?:\/\//i, '')
    .slice(0, 50)
    .replace(/[^a-z0-9-_]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return name.toLowerCase() || 'qrcode'
}
