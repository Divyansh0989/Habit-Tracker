export const dateKey = (d = new Date()) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
export const monthKey = dateKey().slice(0,7)
export function daysInMonth(month) {
  const [year,m]=month.split('-').map(Number)
  return new Date(year,m,0).getDate()
}
export function seedData() {
  const today = new Date().getDate(), createdAt = dateKey()
  const habits = [
    {id:'focus', name:'Deep Work', unit:'min', target:90,category:'focus',targetDaysPerWeek:5,color:'#4ecdc4',createdAt},
    {id:'read', name:'Reading', unit:'min', target:60,category:'learning',targetDaysPerWeek:5,color:'#e5a93c',createdAt},
    {id:'move', name:'Movement', unit:'min', target:30,category:'fitness',targetDaysPerWeek:4,color:'#62d39b',createdAt},
    {id:'reflect', name:'Reflection', unit:'min', target:15,category:'wellness',targetDaysPerWeek:7,color:'#7a9cff',createdAt},
    {id:'sleep', name:'Sleep Routine', unit:'hrs', target:8,category:'wellness',targetDaysPerWeek:7,color:'#ff5d73',createdAt}
  ]
  const edits = {}
  habits.forEach((h,j) => {
    for(let d=1;d<=today;d++) {
      const n = (d*7+j*3)%13
      edits[monthKey+'-'+String(d).padStart(2,'0')+'_'+h.id] = {status:n===0?'Skipped':n<3?'Partial':'Completed', note:''}
    }
  })
  return {version:1, mode:'demo', habits, edits,
    wellness:Object.fromEntries(Array.from({length:today},(_,i)=>[monthKey+'-'+String(i+1).padStart(2,'0'),Object.fromEntries(['Sleep','Nutrition','Energy','Activity'].map((k,j)=>[k,(i*3+j*7)%4]))])),
    schedule:{},
    focus: Array.from({length:7},(_,i)=>({date:dateKey(new Date(Date.now()-(6-i)*86400000)), minutes:[65,90,45,110,75,95,80][i]})),
    books:[
      {id:'B01',title:'The Creative Act',pages:210,total:432,status:'Reading'},
      {id:'B02',title:'A Field Guide to Getting Lost',pages:128,total:224,status:'Reading'},
      {id:'B03',title:'Thinking in Systems',pages:96,total:240,status:'Reading'}
    ],
    sessions:[{date:dateKey(),minutes:48,pages:24}],
    logs:[
      {id:142,date:dateKey(),title:'A clear afternoon',body:'A focused stretch of work made space for a quieter evening. The reading session helped me connect ideas across projects.',mood:8,energy:7},
      {id:141,date:dateKey(new Date(Date.now()-86400000)),title:'Finding the rhythm',body:'Kept the morning routine simple. A walk after lunch restored my attention.',mood:7,energy:8},
      {id:140,date:dateKey(new Date(Date.now()-172800000)),title:'Notes from the desk',body:'Finished the first draft and marked questions for tomorrow.',mood:6,energy:5}
    ],
    principles:[{id:1,text:'Protect the first hour for meaningful work.',pinned:true},{id:2,text:'Record observations before drawing conclusions.',pinned:true},{id:3,text:'Consistency compounds over time.',pinned:true}],
    goals:[{id:1,name:'Sustained focus',habit:'focus',progress:72},{id:2,name:'Reading practice',habit:'read',progress:58},{id:3,name:'Daily movement',habit:'move',progress:81},{id:4,name:'Reflection rhythm',habit:'reflect',progress:64}],
    wins:[{date:dateKey(),text:'Completed a focused work block'},{date:dateKey(new Date(Date.now()-86400000)),text:'Kept the reading streak alive'}],
    settings:{theme:'OBSIDIAN',telemetry:true,animations:true,sounds:false,compact:false,grid:60,glow:55,cadence:30,focusMinutes:25}
  }
}
export function blankData() {
  return {...seedData(),mode:'blank',habits:[],edits:{},focus:[],books:[],sessions:[],logs:[],principles:[],goals:[],wins:[],wellness:{},schedule:{}}
}
export const storageKey = 'archive_chronos_v1'
export function loadData(storage=globalThis.localStorage) {
  try {
    const data=JSON.parse(storage.getItem(storageKey)||storage.getItem('chronos-atlas-v1'))
    if(data?.version===1 && data.habits && data.settings) {
      data.habits=data.habits.map((habit,index)=>({
        ...habit,
        category:habit.category||'custom',
        targetDaysPerWeek:Math.min(7,Math.max(1,Number(habit.targetDaysPerWeek)||7)),
        color:habit.color||['#4ecdc4','#e5a93c','#62d39b','#7a9cff','#ff5d73'][index%5],
        createdAt:habit.createdAt||dateKey(),
        archived:Boolean(habit.archived)
      }))
      return data
    }
  } catch {}
  return seedData()
}
