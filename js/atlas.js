/* Orthographic overview using the same land data as the imagery viewer. */
(() => {
  const home = document.querySelector('#home');
  const canvas = document.querySelector('#atlas canvas');
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const places = [[-82.32,29.65,'Gainesville'],[78.49,17.39,'Hyderabad']];
  const buttons = [...document.querySelectorAll('[data-place]')];
  const rad = Math.PI / 180;
  let lon = -70, lat = 20, active = 0, frame;
  home.locationCenter = places[0].slice(0,2);
  const dots = [];
  function draw() {
    const a = lat*rad, ca = Math.cos(a), sa = Math.sin(a);
    function project(x,y) {
      const u = (x-lon)*rad, v = y*rad, z = Math.cos(v)*Math.cos(u);
      return [480+385*Math.cos(v)*Math.sin(u),480-385*(Math.sin(v)*ca-z*sa),sa*Math.sin(v)+ca*z];
    }
    const circle = (x,y,r) => {ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);};
    ctx.clearRect(0,0,960,960);
    const ocean = ctx.createRadialGradient(330,260,0,480,480,386);
    ocean.addColorStop(0,'#194557'); ocean.addColorStop(.9,'#0a1a28'); ocean.addColorStop(1,'#224555');
    ctx.fillStyle = ocean; ctx.strokeStyle = '#82ccd5';
    circle(480,480,385);ctx.fill();ctx.stroke();
    ctx.strokeStyle = '#97cbd331';
    for(let i=-180;i<180;i+=15){
      for(const meridian of [true,false]){
        if(!meridian && Math.abs(i)>=90) continue;
        ctx.beginPath();let pen=false;
        for(let j=-180;j<=180;j+=2){
          if(meridian && Math.abs(j)>90) continue;
          const [x,y,z] = meridian ? project(i,j) : project(j,i);
          if(z>0) pen ? ctx.lineTo(x,y) : ctx.moveTo(x,y);
          pen=z>0;
        }
        ctx.stroke();
      }
    }
    ctx.fillStyle='#8cd5ce';
    for(const point of dots){
      const [x,y,z]=project(...point);
      if(z>0){const size=1+3*z;ctx.fillRect(x,y,size,size);}
    }
    ctx.strokeStyle='#d2e9e855';
    circle(480,480,413);ctx.setLineDash([2,8]);ctx.stroke();ctx.setLineDash([]);
    ctx.beginPath();ctx.ellipse(480,480,475,172,-.39,0,Math.PI*2);ctx.stroke();
    const [lng,latitude,name] = places[active];
    const [x,y,z] = project(lng,latitude);
    if(z>.2){
      ctx.fillStyle='#ffe391';ctx.strokeStyle='#ffe391';circle(x,y,8);ctx.fill();circle(x,y,17);ctx.stroke();
      ctx.font='500 24px monospace';
      const left=x>635?x-207:x+22;
      ctx.fillStyle='#08151f';ctx.fillRect(left,y-23,184,44);
      ctx.fillStyle='#ffe391';ctx.fillText(name,left+12,y+7);
    }
  }
  draw();
  fetch('data/land-110m.geojson').then(r=>r.json()).then(data=>{
    // Rasterize land once, then sample evenly spaced latitude bands.
    const mask=document.createElement('canvas');
    mask.width=720;mask.height=360;
    const m=mask.getContext('2d');
    for(const feature of data.features){
      const g=feature.geometry;
      for(const poly of g.type==='Polygon'?[g.coordinates]:g.coordinates){
        m.beginPath();
        for(const ring of poly){
          ring.forEach(([x,y],i)=>m[i?'lineTo':'moveTo'](360+2*x,180-2*y));m.closePath();
        }
        m.fill('evenodd');
      }
    }
    const pixels=m.getImageData(0,0,720,360).data;
    for(let y=-89;y<90;y+=1.1)for(let x=-180;x<180;x+=1.1/Math.cos(y*rad)){
      if(pixels[4*(Math.floor(180-y*2)*720+Math.floor(360+x*2))+3]>110)dots.push([x,y]);
    }
    draw();
  }).catch(()=>canvas.setAttribute('aria-label','Location overview. Coastline data unavailable.'));
  let drag, resumeAt=0, accumulated=0;
  const imagery=document.querySelector('#map');
  const hold=()=>{resumeAt=performance.now()+3500;};
  for(const event of ['pointerdown','pointerup','wheel','keydown']){
    imagery.addEventListener(event,hold,{passive:true});
  }
  home.rotateGlobe=(time,dt)=>{
    if(drag || time<resumeAt)return;
    accumulated+=dt;
    if(accumulated<32)return;
    const step=accumulated*.008;
    accumulated=0;
    if(imagery.hidden){
      lon=(lon+step)%360;
      draw();
    } else {
      const map=window.__globe;
      if(map && !map.isMoving() && map.getZoom()<4.5){
        const c=map.getCenter();
        map.jumpTo({center:[c.lng+step,c.lat]});
      }
    }
  };
  canvas.onpointerdown=e=>{
    cancelAnimationFrame(frame);
    drag={x:e.clientX,lon};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onlostpointercapture=()=>{drag=null;hold();};
  canvas.onpointermove=e=>{
    if(!drag)return;
    lon=drag.lon-(e.clientX-drag.x)*180/Math.min(canvas.clientWidth,canvas.clientHeight);
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(draw);
  };
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();hold();
    cancelAnimationFrame(frame);
    lon+=e.key==='ArrowLeft'?-10:10;
    draw();
  };
  buttons.forEach((button,i)=>button.onclick=()=>{
    active=i;hold();
    buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
    const center=home.locationCenter=places[i].slice(0,2);
    window.__globe?.easeTo({center,zoom:2.4,duration:reduce.matches?0:1100});
    cancelAnimationFrame(frame);
    const start=performance.now(), oldLat=lat;
    const from=lon+360*Math.round((center[0]+12-lon)/360);
    function step(t){
      const p=reduce.matches?1:Math.min(1,(t-start)/1050);
      const f=p*p*(3-2*p);
      lon=from+(center[0]+12-from)*f;lat=oldLat+(center[1]-10-oldLat)*f;
      draw();if(p<1)frame=requestAnimationFrame(step);
    }
    frame=requestAnimationFrame(step);
  });
  const grid=document.querySelector('#research .grid');
  const filters=document.createElement('div');
  filters.className='filters';filters.setAttribute('role','group');filters.setAttribute('aria-label','Filter projects');
  const topics=['Water','Water','Soils','Water','Land cover','Soils'];
  const count=document.createElement('span');count.setAttribute('role','status');
  for(const topic of ['All',...new Set(topics)]){
    const b=document.createElement('button');b.textContent=topic;
    b.setAttribute('aria-pressed',String(topic==='All'));
    b.onclick=()=>{
      filters.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
      let n=0;
      [...grid.children].forEach((el,i)=>{
        el.hidden=topic!=='All' && topics[i]!==topic;
        if(!el.hidden)n++;
      });
      count.textContent=n+(n===1?' project':' projects');
    };
    filters.append(b);
  }
  filters.append(count);grid.before(filters);
})();
