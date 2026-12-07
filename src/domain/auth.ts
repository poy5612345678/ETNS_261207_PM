// 관리자 로그인 확인 (순수 함수)
//
// 주의: 서버가 없는 브라우저 전용 앱이라 이 확인은 "화면 잠금"일 뿐 보안 장치가 아니다.
// 코드와 브라우저 저장소는 개발자 도구로 볼 수 있다. 비밀번호를 평문으로 두지 않으려고
// SHA-256 해시만 둔다(짧은 비밀번호는 해시도 쉽게 역산되므로 보호 효과는 없다).

export const ADMIN_ID = 'admin'
/** SHA-256("1234") */
const ADMIN_PASSWORD_SHA256 = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4'

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export type LoginResult = { ok: true } | { ok: false; message: string }

export async function verifyLogin(id: string, password: string): Promise<LoginResult> {
  if (!id.trim() || !password) return { ok: false, message: '아이디와 비밀번호를 모두 입력하세요.' }
  const idOk = id.trim() === ADMIN_ID
  const pwOk = (await sha256Hex(password)) === ADMIN_PASSWORD_SHA256
  // 어느 쪽이 틀렸는지는 알려 주지 않는다
  return idOk && pwOk ? { ok: true } : { ok: false, message: '아이디 또는 비밀번호가 맞지 않습니다.' }
}
