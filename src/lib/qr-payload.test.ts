import { expect, test } from 'bun:test'
import { suggestedName, wifiPayload } from './qr-payload'

test('a Wi-Fi code escapes the characters that would end a field early', () => {
  expect(wifiPayload('MyNet', 'hunter2', 'WPA')).toBe('WIFI:T:WPA;S:MyNet;P:hunter2;;')
  expect(wifiPayload('Cafe: "Kopi"', 'a;b,c\\d', 'WPA')).toBe('WIFI:T:WPA;S:Cafe\\: \\"Kopi\\";P:a\\;b\\,c\\\\d;;')
})

test('a suggested name is safe for a file and never empty', () => {
  expect(suggestedName('https://example.com/a?b=1')).toBe('example-com-a-b-1')
  expect(suggestedName('wifi-My Net')).toBe('wifi-my-net')
  expect(suggestedName('日本')).toBe('qrcode')
})
