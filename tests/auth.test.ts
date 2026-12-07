import { describe, expect, it } from 'vitest'
import { ADMIN_ID, sha256Hex, verifyLogin } from '../src/domain/auth'

describe('verifyLogin', () => {
  it('admin / 1234 만 통과', async () => {
    expect(await verifyLogin('admin', '1234')).toEqual({ ok: true })
    expect(await verifyLogin(' admin ', '1234')).toEqual({ ok: true }) // 아이디 앞뒤 공백 허용
  })

  it('틀리면 어느 쪽이 틀렸는지 알려 주지 않음', async () => {
    const wrongPw = await verifyLogin('admin', '12345')
    const wrongId = await verifyLogin('Admin', '1234')
    expect(wrongPw).toEqual({ ok: false, message: '아이디 또는 비밀번호가 맞지 않습니다.' })
    expect(wrongId).toEqual(wrongPw)
    expect(await verifyLogin('admin', ' 1234')).toMatchObject({ ok: false }) // 비밀번호 공백은 그대로
  })

  it('빈칸이면 입력 안내', async () => {
    expect(await verifyLogin('', '1234')).toMatchObject({ ok: false, message: expect.stringMatching(/모두 입력/) })
    expect(await verifyLogin(ADMIN_ID, '')).toMatchObject({ ok: false, message: expect.stringMatching(/모두 입력/) })
  })

  it('SHA-256 계산', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})
