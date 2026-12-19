import test from 'node:test'
import assert from 'node:assert/strict'
import {blankData,seedData,daysInMonth,dateKey} from '../src/data/seed.js'
test('calendar includes leap years and short months',()=>{
  assert.equal(daysInMonth('2024-02'),29)
  assert.equal(daysInMonth('2025-02'),28)
  assert.equal(daysInMonth('2026-04'),30)
})
test('blank archive contains no activity records',()=>{
  const d=blankData()
  for(const k of ['habits','focus','books','sessions','logs','principles','goals','wins']) assert.equal(d[k].length,0,k)
  for(const k of ['edits','wellness','schedule']) assert.deepEqual(d[k],{},k)
  assert.equal(d.mode,'blank')
})
test('demo archive round trips without data loss',()=>{
  const d=seedData()
  assert.equal(d.mode,'demo')
  assert.equal(d.focus.at(-1).date,dateKey())
  assert.deepEqual(JSON.parse(JSON.stringify(d)),d)
})
