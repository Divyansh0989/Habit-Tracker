import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {blankData,seedData,loadData,storageKey} from '../src/data/seed.js'
import {exportArchive,importArchive} from '../src/data/archive.js'

test('isolated storage export, reset, and import preserve every field',()=>{
  const memory=new Map()
  globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v))}
  try {
    const original=seedData()
    original.annotations=[{date:'2026-01-02',type:'Notes',text:'Round trip'}]
    original.schedule={0:['Reading block']}
    localStorage.setItem(storageKey,JSON.stringify(original))
    const file=exportArchive(loadData())
    localStorage.setItem(storageKey,JSON.stringify(blankData()))
    assert.equal(loadData().habits.length,0)
    localStorage.setItem(storageKey,JSON.stringify(importArchive(file)))
    assert.deepEqual(loadData(),original)
  } finally {delete globalThis.localStorage}
})

test('all five routes render blank data without invalid SVG numbers',async()=>{
  const server=await createServer({server:{middlewareMode:true},appType:'custom'})
  try {
    for(const [file,name,route] of [
      ['Command','Command','/'],['Reading','Reading','/reading'],
      ['Diary','Diary','/diary'],['Vault','Vault','/vault'],['Settings','Settings','/settings']
    ]){
      const mod=await server.ssrLoadModule('/src/screens/'+file+'.jsx')
      const html=renderToStaticMarkup(React.createElement(mod[name],{data:blankData(),route,update:()=>{},go:()=>{}}))
      assert.ok(html.length>100,route)
      assert.doesNotMatch(html,/NaN|Infinity|undefined/,route)
    }
  } finally {await server.close()}
})
