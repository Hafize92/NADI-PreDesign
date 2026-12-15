const assert=require('node:assert/strict')
const earth=require('./dist/earth-drain.js'),drain=require('./dist/drainage-check.js')
require('./dist/escp.js')
const {calcTrap,calcBasin}=ESCPDesign
const close=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const earthDrain={designer:'QA',area:.547,stationId:'3628001',station:'Pintu Kaw. Pulau Kertam',lambda:50.024,kappa:.211,theta:.089,eta:.716,ari:2,c:.6,lo:64,so:1,horton:.035,lch:195.6,vtravel:1,gradient:500,base:1,sideSlope:2,depth:.6,manning:.03}
close(earth.calculate(earthDrain).tc,18.24)
const trap={...earthDrain,tc:18.24,storageDepth:1,baseLength:12,baseWidth:4,embankmentHeight:.15,spillwayWidth:2,spillwayHead:.2,spillwayManning:.03,exitSlope:4.2,outletProtection:'Rock / riprap'}
// Fixed geometry preserves imported dimensions. Automatic sizing checks both limits.
const fixed=calcTrap({...trap,storageDepth:1.2})
close(fixed.ratio,16.8/8.8)
assert.equal(fixed.checks.ratio,false)
const automatic={...trap,baseLength:''}
for(const [storageDepth,length] of [[1,12],[1.2,12.8],[1.5,14]]){
 const r=calcTrap({...automatic,storageDepth})
 close(r.l,length);close(r.ratio,2)
 assert.ok(r.checks.storage&&r.checks.ratio)
 assert.ok(!('quality' in r.checks))
 assert.equal(r.pass,true)
 assert.equal(r.visualFail,false)
}
const byVolume=calcTrap({...automatic,area:1})
assert.ok(byVolume.ratio>2&&byVolume.v>=125)
assert.ok(calcTrap({...automatic,area:1,baseLength:byVolume.l-.01}).v<125)
assert.equal(calcTrap({...automatic,storageDepth:''}).valid,false)
const t=calcTrap(trap)
close(t.v,85.33333333);close(t.Sc,1.77744459);close(t.Ve,1.42433,.00001);close(t.i,158.706,.001);
assert.equal(t.pass,true)
assert.equal(fixed.pass,false)
assert.equal(calcTrap({...trap,baseLength:6}).pass,false)
assert.equal(calcTrap({...trap,spillwayWidth:.2}).pass,false)
assert.equal(calcTrap({...trap,c:.15}).pass,true)
assert.equal(calcTrap({...trap,area:.1}).pass,true)
for(const key of ['area','c'])assert.equal(calcTrap({...trap,[key]:''}).valid,false)
assert.equal(calcTrap({...trap,effectiveArea:.08}).pass,true)
assert.ok(Number.isNaN(calcTrap({...trap,exitSlope:1}).spill))
assert.equal(calcTrap({...trap,tc:4}).pass,false)
close(calcTrap({...trap,baseWidth:6,baseLength:16,storageDepth:.6}).v,74.592)
// MSMA Appendices 12.E and F. Use the 20 min duration in 12.F and unrounded dimensions.
const basin={designer:'QA',stationId:'4513033',lambda:42.004,kappa:.164,theta:.046,eta:.802,area:3.11,tc:20,c:.5,basinType:'dry',settlingDepth:.6,surfaceWidth:15,spillwayWidth:1.5,spillwayHead:.3,orificeHead:.3,orificeDiameter:.45,orificeCount:1,drawdown:24}
const dry=calcBasin(basin),wet=calcBasin({...basin,basinType:'wet',runoffClass:'very-high',settlingDepth:.75,surfaceWidth:16})
assert.deepEqual([dry.total,dry.l1,dry.y2,dry.pass],[933,52,.8,true])
assert.deepEqual([wet.total,wet.l1,wet.y2,wet.checks.wetVolume],[1586.1,67,1,false])
assert.equal(calcBasin({...basin,sizingTc:10}).total,933)
const between=calcBasin({...basin,tc:25})
assert.equal(between.tableTc,20);assert.equal(between.pass,false)
assert.equal(calcBasin({...basin,tc:61}).valid,false)
close(dry.q,.576,.0005);close(dry.orifice,.23,.005);close(dry.spill,.365,.0005)
assert.equal(calcBasin({...basin,drawdown:25}).pass,false)
assert.equal(calcBasin({...basin,surfaceWidth:1}).checks.geometry,false)
const reach=(from,to,diameter,inflow,startIL=9,endIL=8)=>({from,to,type:'pipe-culvert',section:{diameter,inflow,startIL,endIL,length:500,manning:.015}})
const drainageCheck={designer:'QA',layout:'single',pointLevels:{A:12,B:12,C:12,D:12},reaches:[reach('A','B',100,.14)]}
const run=(...reaches)=>drain.calculate({...drainageCheck,layout:reaches.length===1?'single':'continuous',reaches})
const small=run(...drainageCheck.reaches),large=run(reach('A','B',1200,.14))
assert.ok(!small.pass&&large.pass)
close(large.qAllow/small.qAllow,12**(8/3))
const net=run(reach('C','D',300,0,8,7),reach('A','C',600,.07),reach('B','C',600,.07))
close(net.results[0].qDesign,.14);assert.equal(net.pass,false)
for(const [type,dimensions,expected] of [['box-culvert',{w:1000,d:1000},1],['half-round',{h1:50,fb:50,w1:1000,w2:1000},Math.PI/8]]){
const a=reach('A','B',0,.1);a.type=type;Object.assign(a.section,dimensions);close(run(a).area,expected)}
console.log({Sc:t.Sc,Ve:t.Ve,dry:dry.provided,wet:wet.provided,small:small.qAllow,large:large.qAllow,junction:net.results[0].qDesign})
module.exports={earthDrain,escp:{trap,basin},drainageCheck}
