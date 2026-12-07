import pathlib, re, html
from informe import DIAG
OUT = pathlib.Path(__file__).resolve().parent.parent
items = []
_NOTES = {d[0]: d[3] for d in DIAG}
for i, (n, t, _h, _txt) in enumerate(DIAG, 1):
    svg = (OUT / 'svg' / f'{n}.svg').read_text(encoding='utf-8')
    svg = re.sub(r'^<\?xml[^>]*>\s*', '', svg)
    svg = svg.replace('<svg ', f'<svg id="svg{i}" ', 1)
    svg = re.sub(r'id="ah-', f'id="s{i}ah-', svg).replace('url(#ah-', f'url(#s{i}ah-').replace('id="sombra"', f'id="s{i}sombra"').replace('url(#sombra)', f'url(#s{i}sombra)')
    items.append((i, n, t, svg))
nav = ''.join(f'<button data-i="{i}">{i}. {html.escape(t)}</button>' for i, n, t, s in items)
slides = ''.join(f'<section class="sl" id="sl{i}" hidden><header><h2>Figura {i}. {html.escape(t)}</h2><p>{re.sub(r'<[^>]+>', '', _NOTES[n]).split('. ')[0]}.</p>'
                 f'<div class="tools"><button class="zm" data-z="1.25">+</button><button class="zm" data-z="0.8">−</button><button class="zm" data-z="0">Ajustar</button>'
                 f'<a href="drawio/{n}.drawio" download>.drawio</a><a href="png/{n}.png" download>PNG</a></div></header><div class="view">{s}</div></section>' for i, n, t, s in items)
doc = f'''<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Diagramas del sistema PQRS · Alcaldía de Villa Esperanza</title><style>
body{{margin:0;font-family:Arial,Helvetica,sans-serif;display:flex;height:100vh;color:#1d2733;background:#f4f6f9}}
nav{{width:300px;background:#1F3A5F;color:#fff;overflow:auto;padding:16px 10px;box-sizing:border-box;flex:none}}
nav h1{{font-size:17px;margin:0 6px 4px}} nav p{{font-size:12px;opacity:.8;margin:0 6px 14px}}
nav button{{display:block;width:100%;text-align:left;background:none;border:0;color:#dfe8f3;padding:8px 10px;font-size:13.5px;border-radius:6px;cursor:pointer}}
nav button.on,nav button:hover{{background:#2F7DC1;color:#fff}}
main{{flex:1;display:flex;flex-direction:column;min-width:0}} .sl{{display:flex;flex-direction:column;height:100%}} .sl[hidden]{{display:none}}
header{{padding:10px 18px;background:#fff;border-bottom:1px solid #d5dce3}} header h2{{margin:0;font-size:18px}} header p{{margin:3px 0 6px;font-size:13px;color:#4a5a6a}}
.tools{{display:flex;gap:6px;align-items:center}} .tools button,.tools a{{border:1px solid #9aa5b1;background:#fff;border-radius:5px;padding:4px 10px;font-size:13px;cursor:pointer;color:#1F3A5F;text-decoration:none}}
.view{{flex:1;overflow:hidden;position:relative;cursor:grab;background:#fff;touch-action:none;user-select:none;-webkit-user-select:none;overscroll-behavior:contain}} .view.dragging{{cursor:grabbing}} .view svg{{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;user-select:none;-webkit-user-select:none}} .view svg *{{pointer-events:none;user-select:none;-webkit-user-select:none}}
</style></head><body><nav><h1>Sistema PQRS · Villa Esperanza</h1><p>Análisis AS-IS, TO-BE y arquitectura · 10 diagramas · rueda del ratón para ampliar, arrastre para desplazar</p>{nav}</nav><main>{slides}</main>
<script>
const st={{}};
function apply(i){{const s=st[i];document.getElementById('svg'+i).style.transform=`translate(${{s.x}}px,${{s.y}}px) scale(${{s.k}})`;}}
function fit(i){{const v=document.querySelector('#sl'+i+' .view'),g=document.getElementById('svg'+i);const w=+g.getAttribute('width'),h=+g.getAttribute('height');
 const k=Math.min(v.clientWidth/w,v.clientHeight/h);st[i]={{k,x:(v.clientWidth-w*k)/2,y:(v.clientHeight-h*k)/2}};apply(i);}}
function show(i){{document.querySelectorAll('.sl').forEach(s=>s.hidden=true);document.getElementById('sl'+i).hidden=false;
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.i==i));fit(i);location.hash=i;}}
function zoom(i,f,cx,cy){{const s=st[i];const k=Math.max(.1,Math.min(6,s.k*f));s.x=cx-(cx-s.x)*k/s.k;s.y=cy-(cy-s.y)*k/s.k;s.k=k;apply(i);}}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>show(+b.dataset.i));
document.querySelectorAll('.sl').forEach(sl=>{{const i=+sl.id.slice(2),v=sl.querySelector('.view');
 v.addEventListener('wheel',e=>{{e.preventDefault();const r=v.getBoundingClientRect();zoom(i,e.deltaY<0?1.15:0.87,e.clientX-r.left,e.clientY-r.top);}},{{passive:false}});
 let d=null;
 function stop(e){{if(!d||(e&&e.pointerId!==d.id))return;const id=d.id;d=null;v.classList.remove('dragging');if(v.hasPointerCapture(id))v.releasePointerCapture(id);}}
 v.addEventListener('pointerdown',e=>{{if(!e.isPrimary||e.button!==0||d)return;e.preventDefault();d={{id:e.pointerId,x:e.clientX,y:e.clientY}};v.setPointerCapture(e.pointerId);v.classList.add('dragging');}});
 v.addEventListener('pointermove',e=>{{if(!d||e.pointerId!==d.id)return;if(e.pointerType==='mouse'&&!(e.buttons&1)){{stop(e);return;}}e.preventDefault();st[i].x+=e.clientX-d.x;st[i].y+=e.clientY-d.y;d.x=e.clientX;d.y=e.clientY;apply(i);}});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])v.addEventListener(event,stop);
 v.addEventListener('selectstart',e=>e.preventDefault());v.addEventListener('dragstart',e=>e.preventDefault());
 window.addEventListener('blur',()=>stop());document.addEventListener('visibilitychange',()=>{{if(document.hidden)stop();}});
 sl.querySelectorAll('.zm').forEach(b=>b.onclick=()=>{{const z=+b.dataset.z;if(!z)fit(i);else zoom(i,z,v.clientWidth/2,v.clientHeight/2);}});}});
window.onresize=()=>{{const a=document.querySelector('.sl:not([hidden])');if(a)fit(+a.id.slice(2));}};
show(+(location.hash.slice(1))||1);
</script></body></html>'''
(OUT / 'presentacion-diagramas.html').write_text(doc, encoding='utf-8')
print('ok', len(doc))
