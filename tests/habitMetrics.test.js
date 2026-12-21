import test from 'node:test'
import assert from 'node:assert/strict'
import { getHabitMetrics } from '../src/data/habitMetrics.js'

test('monthly charts count completed records only and update together', () => {
  const habits=[{id:'a',name:'A'},{id:'b',name:'B'}]
  const edits={
    '2028-02-01_a':{status:'Completed'},
    '2028-02-08_b':{status:'Partial'},
    '2028-02-29_b':{status:'Completed'},
    '2028-03-01_a':{status:'Completed'},
  }
  const now=new Date(2028,2,1,12)
  const m=getHabitMetrics(habits,edits,'2028-02',now)
  assert.equal(m.days,29)
  assert.deepEqual([m.goal,m.done,m.left,m.percent],[58,2,56,3])
  assert.equal(m.daily[0].percent,50)
  assert.equal(m.daily[7].percent,0)
  assert.equal(m.weekly[4].percent,50)
  edits['2028-02-08_b'].status='Completed'
  assert.equal(getHabitMetrics(habits,edits,'2028-02',now).done,3)
})

test('empty tracker has finite zero metrics', () => {
  const m=getHabitMetrics([],{},'2026-12')
  assert.deepEqual([m.goal,m.done,m.left,m.percent],[0,0,0,0])
  assert.ok(m.daily.every(d=>d.percent===0))
})
