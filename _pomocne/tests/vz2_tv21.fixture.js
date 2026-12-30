'use strict';
// Synthetic complete snapshots. No export of the shared dataset is needed.
const id = value => value.toString(16).padStart(32,'0');
const text = '  {"ref":"není odkaz"}\r\nHH | x?-- |\rTip:\t🥁 (o)  \n<poznámka>\n';
const legacy = {schema_version:1, sections:[{id:id(1), name:'Sloka', bars:[
    {id:id(2), base:'ride', fill:1, crash:false, special:null, detail:text}
]}]};
const bar = (n,detail) => ({id:id(n), kind:'rhythm', base:'hihat', meter:{numerator:4, denominator:4, groups:[1,1,1,1]},
    marks:[], unresolved_fill:null, detail});
const v1 = {schema_version:2, sections:[{id:id(1), name:'Sloka', bars:[bar(2,text)]}]};
const score = {id:id(10), version:2, meter:{numerator:3,denominator:4,groups:[1,1,1]}, grid:{subdivision:'sixteenth'},
    rows:[
        {id:id(30), instrument:'SD', label:'Virbl 🥁', cells:['drum','ghost',null,'flam','drumAccent',null,'dot',null,'cymbal','cymbalAccent',null,null]},
        {id:id(31), instrument:'SD', label:'Druhý', cells:Array(12).fill(null)},
        {id:id(32), instrument:null, label:'Vlastní', cells:Array(12).fill(null)}
    ]};
const v2 = {schema_version:3, sections:[{id:id(1),name:'Sloka',bars:[bar(3,{ref:id(10)})]}], details:[score]};
const mixed = structuredClone(v2);
mixed.details.push({...structuredClone(score), id:id(11)}, {...structuredClone(score), id:id(12), rows:[]});
mixed.sections[0].bars.unshift(bar(2,text));
mixed.sections.push({id:id(4),name:'Refrén',bars:[bar(5,{ref:id(10)}),bar(6,{ref:id(11)}),bar(7,{ref:id(12)})]});
const broken = structuredClone(mixed);
broken.sections[0].bars[1].detail.ref = id(999);
const unknown = {...mixed, schema_version:4, future:{keep:'beze změny'}};
const history = [legacy,v1,v2,mixed,broken,unknown];
module.exports = {id, text, legacy, v1, v2, mixed, broken, unknown, history};
