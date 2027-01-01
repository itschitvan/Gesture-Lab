import {readFileSync as read,writeFileSync} from 'node:fs'
const source=f=>read(new URL(f,import.meta.url),'utf8')
writeFileSync(new URL('LYRA.html',import.meta.url),source('template.html').replace('/* engine */',()=>source('../../packages/gestures/cross.mjs')+source('play.mjs')))
