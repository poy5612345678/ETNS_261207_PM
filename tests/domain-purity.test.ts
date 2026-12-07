/** 원칙: 규칙 로직(src/domain)은 화면·브라우저 저장소와 분리된 순수 코드 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '../src/domain')
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(path.join(dir, d.name)) : [path.join(dir, d.name)]))

const FORBIDDEN = [
  /from ['"]react/, /from ['"]zustand/, /from ['"]xlsx/, /from ['"]recharts/,
  /from ['"]@\/(lib|store|features|components)/, /from ['"]\.\.\/\.\.\/(lib|store|features|components)/,
  /\bwindow\./, /\bdocument\./, /\bindexedDB\b/, /\blocalStorage\b/, /\bfetch\(/, /\bXMLHttpRequest\b/,
]

describe('src/domain 순수성', () => {
  it.each(files(ROOT).map((f) => [path.relative(ROOT, f), f]))('%s', (_rel, file) => {
    const src = fs.readFileSync(file, 'utf8')
    expect(FORBIDDEN.filter((re) => re.test(src)).map(String)).toEqual([])
  })
})
