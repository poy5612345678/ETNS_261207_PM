import { describe, expect, it } from 'vitest'
import { hitsOf, run, sheet } from '../helpers'

describe('R5 인원 변동', () => {
  it('퇴사·입사를 참고로 표시', () => {
    const r = run(sheet('prev', [{ empNo: 'A' }, { empNo: 'B' }]), sheet('curr', [{ empNo: 'A' }, { empNo: 'C' }]))
    expect(hitsOf(r, 'R5').map((h) => [h.key, h.subId, h.severity])).toEqual([
      ['B', 'left', 'info'],
      ['C', 'joined', 'info'],
    ])
  })

  it('퇴사자 행은 전월 값으로 이름·부서를 채운다', () => {
    const r = run(sheet('prev', [{ empNo: 'B', name: '퇴사자', dept: '영업팀' }]), sheet('curr', [{ empNo: 'A' }]))
    const left = r.exceptions.find((e) => e.key === 'B')!
    expect([left.name, left.dept, left.prev?.empNo, left.curr]).toEqual(['퇴사자', '영업팀', 'B', undefined])
  })

  it('당월에 사번이 중복돼도 전월에 있으면 퇴사·입사로 보지 않음', () => {
    const r = run(sheet('prev', [{ empNo: 'A' }]), sheet('curr', [{ empNo: 'A' }, { empNo: 'A' }]))
    expect(hitsOf(r, 'R5')).toHaveLength(0)
  })
})

describe('R6 데이터 품질', () => {
  it('사번 중복: 해당 행 모두 높음, 행별로 분리된 key', () => {
    const r = run(sheet('prev', [{ empNo: 'A' }]), sheet('curr', [{ empNo: 'A' }, { empNo: 'A' }]))
    const hits = hitsOf(r, 'R6')
    expect(hits.map((h) => [h.key, h.subId, h.severity])).toEqual([
      ['A#당월2행', 'dupEmpNo', 'high'],
      ['A#당월3행', 'dupEmpNo', 'high'],
    ])
    expect(hits[0]!.formula).toBe('사번 A: 2행, 3행')
  })

  it('사번 중복 행은 R1 비교에서 제외되고, 비교 표에는 전월 값이 들어간다', () => {
    const r = run(sheet('prev', [{ empNo: 'A', grossPay: 1_000_000 }]), sheet('curr', [{ empNo: 'A' }, { empNo: 'A' }]))
    expect(hitsOf(r, 'R1')).toHaveLength(0)
    expect(r.exceptions.every((e) => e.prev?.values.grossPay === 1_000_000)).toBe(true)
  })

  it('필수 값 빈칸', () => {
    const r = run(sheet('prev', [{ empNo: 'A' }]), sheet('curr', [{ empNo: 'A', grossPay: null, name: null }]))
    const [hit] = hitsOf(r, 'R6')
    expect(hit).toMatchObject({ subId: 'blank', summary: '당월 필수 값 빈칸: 이름, 총지급액', fields: ['name', 'grossPay'] })
  })

  it('사번 빈칸 행은 별도 key', () => {
    const r = run(sheet('prev', [{ empNo: 'A' }]), sheet('curr', [{ empNo: 'A' }, { empNo: null }]))
    expect(hitsOf(r, 'R6').map((h) => h.key)).toEqual(['(사번없음)#당월3행'])
  })

  it('음수 금액', () => {
    const r = run(sheet('prev', [{ empNo: 'A' }]), sheet('curr', [{ empNo: 'A', employment: -100 }]))
    const hit = hitsOf(r, 'R6').find((h) => h.subId === 'negative')!
    expect(hit.formula).toBe('고용보험 -100원 < 0')
  })

  it('전월 파일 문제도 잡는다', () => {
    const r = run(sheet('prev', [{ empNo: 'A', basePay: null }]), sheet('curr', [{ empNo: 'A' }]))
    expect(hitsOf(r, 'R6').map((h) => h.summary)).toEqual(['전월 필수 값 빈칸: 기본급'])
  })
})
