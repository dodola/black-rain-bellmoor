import {drawIcon} from './icons.js';
import {renderWeaponIcon} from './expedition-weapon-icons.js';

const ink='#171a18', shadow='#303832', steel='#677972', edge='#b1b5a1';
const bronze='#89704c', gold='#cba56c', shine='#eed5a2', hide='#765240';
const sprites=new Map();
const legacy=new Set(['sword','axe','glaive','frost','flare','ward','bell','embers','dodge','potion','clapper','wickpin','spur','recall','bag']);

function painter(c) {
  return {
    shape(color,d){c.fillStyle=color;c.fill(new Path2D(d));},
    line(color,d,w=1){c.strokeStyle=color;c.lineWidth=w;c.lineJoin='bevel';c.lineCap='square';c.stroke(new Path2D(d));},
    rect(color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h);}
  };
}

function object(ctx,key,variant) {
  const {shape:s,line:l,rect:r}=painter(ctx);
  if(key==='head'){
    s(ink,'M4 23L5 12L10 6L17 3L24 7L27 13V25L21 29L16 25L11 28L7 26Z');
    s(steel,'M6 21L7 13L11 8L17 5L23 9L25 15V24L21 27L18 21L14 22L11 26L8 24Z');
    s(shadow,'M17 5L22 10L24 17L18 20L19 25L16 22L12 25L13 17Z');
    s(edge,'M7 15L10 10L15 7L13 10L11 15L8 19Z');s(gold,'M6 16L14 13L24 14L25 16L15 16L8 19Z');
    s(ink,'M8 19L14 17L15 19L10 21ZM17 17L24 16L23 19L18 20Z');r(shine,13,14,3,1);
  }else if(key==='chest'){
    s(ink,'M2 10L7 6H12L14 8H19L20 6H25L30 10L28 15L24 16L23 28L18 30L8 27L7 17L3 15Z');
    s(steel,'M3 11L7 8L11 7L12 10L15 12L20 10L21 7L26 8L29 11L26 14L23 14L22 26L17 28L10 26L9 14L5 14Z');
    s(shadow,'M15 12L18 14L22 12L23 14L21 23L17 27L14 25L15 21L11 20L10 16L14 17Z');
    l(edge,'M4 11L8 9H10M10 14L15 17L21 14M10 20L15 23L21 20');
    l(bronze,'M10 22L16 25L22 22M10 25L16 28L21 25');r(shine,14,17,3,1);
  }else if(key==='off'){
    s(ink,'M4 7L15 3L27 6V17L23 23L16 29L11 26L6 20Z');
    s(gold,'M6 8L15 5L25 7V16L22 22L16 26L12 24L8 19Z');
    s(steel,'M8 9L15 7L23 9V16L21 20L16 24L12 22L9 18Z');
    s(shadow,'M16 7L23 9V16L21 20L16 24Z');
    l(edge,'M10 11L13 10M10 13L13 12');s(bronze,'M15 9H17V13L20 15L17 16V21H15V16L12 15L15 13Z');r(shine,15,13,2,3);
  }else if(key==='hands'){
    s(ink,'M5 7L11 5L15 10L18 7L22 9L24 13L28 10L30 15L26 22L23 26L18 28L13 26L12 22L8 23L4 19L3 13Z');
    s(hide,'M5 8L10 7L14 11L12 14L13 19L9 21L6 18L5 14Z M18 9L21 10L23 15L27 12L28 15L25 18L24 22L20 26L16 26L14 23L14 17Z');
    s(steel,'M5 8L10 6L14 10L10 13L5 11ZM16 13L18 9L21 10L23 14L19 17Z');
    l(edge,'M6 9L10 8M17 13L19 11L21 12M17 20L20 22M7 16L10 18');l(gold,'M17 16L20 18L23 15');
  }else if(key==='feet'){
    s(ink,'M4 6L13 5L16 8L14 18L16 18L18 9L26 8L28 11L25 22L29 23L30 26L27 29H16L12 26L13 23H4L2 20L6 16Z');
    s(hide,'M6 8L12 7L14 9L12 18L15 19L14 21L5 22L4 20L8 17Z M19 11L25 10L26 12L23 22L28 24L27 26L17 27L15 25L19 21Z');
    s(steel,'M6 7L13 6L14 9L7 11ZM18 11L25 9L26 12L18 15Z');l(gold,'M8 14L12 13M19 17L24 16');
    l(edge,'M4 20L8 19M16 25L20 24');l(ink,'M18 27L27 27');
  }else if(key==='belt'){
    s(ink,'M2 10L13 7L25 8L30 11L28 20L18 24L7 23L2 18Z');
    s(hide,'M4 11L13 9L25 10L28 12L26 18L17 21L7 20L4 17Z');
    s(shadow,'M6 11L13 9L24 10L26 12L17 14L9 14Z');l(gold,'M4 12L6 17L13 19M21 19L26 16');
    s(gold,'M12 14L20 13L21 20L13 22Z');s(ink,'M14 16L18 15L19 18L15 20Z');r(shine,13,15,2,2);
  }else if(key==='ring'){
    ctx.strokeStyle=ink;ctx.lineWidth=6;ctx.beginPath();ctx.ellipse(15,19,8,9,.47,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle=bronze;ctx.lineWidth=3;ctx.stroke();l(shine,'M6 22L7 17L9 15M13 26L17 25');
    s(ink,'M12 9L18 4L25 8L24 14L18 18L12 15Z');s(gold,'M13 10L18 6L23 8L22 14L18 16L14 14Z');
    s('#496e68','M15 10L18 7L21 9V12L18 15L15 13Z');r('#b4ddd1',16,9,3,2);
  }else if(key==='neck'){
    l(bronze,'M6 4L8 10L15 17L23 11L27 5',2);l(shine,'M7 5L8 8M10 11L13 14M24 8L25 6');
    s(ink,'M15 13L21 17L22 23L17 29L12 27L9 22L11 16Z');s(gold,'M15 15L20 18V22L16 27L12 24L11 21L13 17Z');
    s('#784842','M15 17L18 19V22L16 25L13 23V20Z');r('#e8a374',14,18,2,3);
  }else if(key==='rune'||key==='gem'){
    s(ink,'M3 22L7 10L14 4L23 5L29 14L26 24L19 29L8 28Z');
    s(key==='gem'?'#4f7876':steel,'M5 21L9 11L15 6L22 7L27 14L24 23L18 27L9 26Z');
    s(key==='gem'?'#7cafa7':edge,'M5 21L9 11L15 6L20 7L14 11L11 20Z');
    s(shadow,'M12 24L18 19L24 10L27 14L24 23L18 27Z');
    if(key==='rune'){
      const marks={reed:'M11 21L17 12L20 13L18 17L14 16M17 19L19 22',toll:'M11 20L13 14L17 11L20 15L19 19ZM15 21H17',
        cinder:'M13 22L11 18L16 14L17 10L20 16L19 20L16 22Z',mist:'M10 18L15 15L20 15M12 21L17 18L21 18',
        thorn:'M11 22L19 11M14 19L12 15M16 16L20 17'};
      l(shine,marks[variant]??marks.reed,1.4);
    }
    else l('#a7dcd1','M8 21L14 12L19 9M12 23L18 18');
  }else if(['amber','jade','opal'].includes(key)){
    const colors={amber:['#79502d','#cc8e46','#ffe0a0'],jade:['#376455','#60a78a','#c8eed3'],opal:['#5d6f8e','#9cafd5','#e4edf0']}[key];
    s(ink,'M3 20L8 9L16 3L24 6L29 14L26 23L18 29L8 27Z');
    s(colors[1],'M5 20L10 10L16 5L23 8L27 14L24 22L18 27L9 25Z');
    s(colors[0],'M13 22L17 13L25 11L27 15L24 22L18 27Z');
    s(colors[2],'M7 19L10 11L16 6L18 8L13 12L11 19Z');l(colors[1],'M18 25L21 20L25 17');
  }else if(key==='ingot'){
    s(ink,'M2 21L7 13L21 6L29 10L30 18L14 27L4 26Z');
    s(steel,'M4 21L9 14L21 8L27 11L28 17L14 25L6 24Z');
    s(edge,'M8 19L10 15L21 10L25 11L13 18Z');s(shadow,'M15 20L27 13V17L15 24Z');l(gold,'M5 22L12 23');
  }else if(key==='scroll'){
    s(ink,'M4 21L14 6L18 3L25 5L28 10L25 14L18 16L12 27L7 29L3 26Z');
    s('#bda67e','M6 21L15 7L19 5L24 6L26 10L23 13L19 12L11 26L7 27L5 25Z');
    s(shadow,'M18 8L21 6L24 7L25 10L22 11L20 10L23 9Z');l(shine,'M7 21L13 13M6 24L9 25');
    s('#9a5d4b','M10 16L12 13L18 17L15 20Z');r(gold,13,16,2,2);
  }else if(key==='cube'||key==='stash'){
    s(ink,'M2 10L16 3L30 10V24L16 31L2 23Z');s('#9a8054','M4 10L16 5L28 10L16 16Z');
    s('#67543b','M4 12L15 17V28L4 22Z');s('#3e443a','M17 17L28 12V23L17 28Z');
    l(gold,'M4 11L16 17L28 11M6 15V21L12 24M19 25L25 22V16');l(shine,'M8 10L16 7L21 9');
    if(key==='cube'){s('#292f2b','M11 10L16 8L21 10L16 13Z');l('#b9caba','M13 10L16 9L18 10L16 11');r(shine,14,18,3,4);}
    else{l(bronze,'M7 8L21 15V25M11 6L25 13V23',2);r(shine,15,17,3,4);}
  }else if(key==='material'){
    s(ink,'M2 21L7 14L13 13L13 8L20 5L25 9L24 14L29 16L30 22L24 27L11 28L3 25Z');
    s(bronze,'M4 21L8 15L15 15L14 9L20 7L23 10L21 16L27 17L28 21L23 25L11 26L5 24Z');
    s(edge,'M7 19L9 16L13 16L12 19ZM15 10L19 8L21 9L20 12Z');s(shadow,'M9 24L15 18L21 17L18 22L13 25ZM22 23L25 18L27 18L26 22Z');
  }else if(key==='book'){
    s(ink,'M2 8L9 5L16 7L23 5L30 8V26L22 24L16 27L9 24L2 26Z');
    s(bronze,'M4 9L10 7L15 9V24L10 22L4 23Z');s('#bbab82','M17 9L23 7L28 8V23L23 21L17 24Z');
    l(shine,'M5 10L10 9L13 10M19 11L23 9');l('#705a42','M19 15L25 13M19 18L25 16M6 15L10 14L13 15');
  }else if(key==='knife'){
    s(ink,'M3 24L11 16L8 13L12 11L15 13L26 4L28 4L25 13L18 19L20 22L17 25L14 22L7 29L3 28Z');
    s(steel,'M14 15L26 6L23 13L17 18Z');l(edge,'M16 15L25 7');l(gold,'M10 14L18 22',2);
    l(hide,'M6 25L12 19',3);l(shine,'M5 26L7 27');
  }else if(key==='hammer'||key==='staff'||key==='scepter'){
    l(ink,'M5 28L23 8',4);l(hide,'M5 27L23 8',2);l(gold,'M5 27L8 24M11 21L13 19');
    if(key==='hammer'){
      s(ink,'M12 6L16 2L29 11L24 20L18 17L19 14L12 10Z');s(steel,'M14 6L16 4L27 12L23 17L20 15L21 13L14 9Z');
      l(edge,'M15 6L24 12');l(bronze,'M19 8L23 11L20 16',2);
    }else{
      s(ink,'M16 10L15 5L19 5L21 2L25 3L26 6L30 5L29 11L23 16Z');
      s(bronze,'M17 9L16 6L20 7L23 4L25 7L28 7L26 11L22 14Z');s(key==='staff'?'#7d99a0':'#a16648','M19 8L22 5L25 7L24 10L21 12Z');r(shine,21,7,2,2);
    }
  }else if(key==='bow'){
    l(ink,'M3 21L4 15L10 9L20 6L26 3L29 4L26 10L24 19L19 25L12 29',3);
    l(gold,'M4 20L5 15L10 10L15 8L21 7L26 4L28 4M28 5L25 11L23 19L18 25L13 28',1.6);
    l('#c0b89c','M4 21L12 28');l(steel,'M5 27L24 9');s(edge,'M20 10L26 6L24 12Z');
  }else if(key==='lightning'){
    s(ink,'M14 2H26L20 11H27L8 30L11 19H5Z');s('#8aaca9','M15 4H23L16 14H23L11 26L15 17H8Z');l('#e7dfb5','M16 5L11 14L15 13');
  }else{
    drawIcon(ctx.canvas,legacy.has(key)?key:'sword');
  }
}

const aliases={blade:'sword',pole:'glaive',hood:'head',coat:'chest',guard:'off',glove:'hands',boot:'feet',girdle:'belt',
  band:'ring',torc:'neck',scrap:'material',glass:'gem',main:'sword',ring1:'ring',ring2:'ring'};

// A full-length figure leaves the active slots readable on both sides.
function figure(ctx,job) {
  const {shape:s,line:l,rect:r}=painter(ctx);
  const cloth=job==='lighter'?'#52665a':'#814b41',fold=job==='lighter'?'#33463c':'#513432';
  s('#111815','M9 87L17 85L26 84L40 86L38 90L17 91L7 90Z');
  s(ink,'M17 23L12 28L9 38L7 52L5 68L3 74L9 77L19 73L28 75L35 77L41 72L35 57L34 34L29 24Z');
  s(cloth,'M18 25L13 29L10 40L8 58L5 72L10 74L15 69L19 70L28 72L34 74L38 71L33 53L31 34L27 26Z');
  s(fold,'M15 31L12 54L8 72L11 71L16 58L20 42L20 66L24 70L24 42L30 56L35 71L37 71L32 47L29 30Z');
  s(ink,'M16 54L23 52L29 54L30 65L28 72L31 82L34 84L33 88L25 88L23 83L22 70L20 64L18 74L19 83L20 86L16 88L9 87L10 84L14 81L13 73L14 62Z');
  s(steel,'M16 61L20 60L18 69L15 73L17 79L16 83L12 84L15 81L14 72Z M24 59L28 60L27 67L25 70L28 78L29 82L27 84L25 81L23 70Z');l(edge,'M15 73L16 78M25 73L27 79M14 84H17M28 85H31');
  s(ink,'M18 21L24 20L30 25L34 27L36 34L34 39L35 48L32 53L29 52L30 59L25 61L21 59L16 61L12 58L15 48L11 49L8 46L9 35L9 30L12 26Z');
  s(steel,'M17 24L22 23L29 26L32 29L31 35L27 39L28 47L25 51L17 50L15 43L15 36L12 35L12 29Z');
  s(shadow,'M23 26L27 27L29 32L25 38L25 45L22 48L18 46L19 39L16 34Z');
  s(edge,'M17 25L21 24L19 28L17 29L15 33L13 32L14 28Z');l('#929f91','M17 34L21 37L26 34M17 40L21 42L26 39');
  s(bronze,'M15 46L22 48L29 45L29 48L23 51L15 49Z');r(shine,21,47,4,3);
  s('#575d51','M15 50L20 52L22 59L16 59L13 57ZM24 51L28 50L29 57L26 59L23 58Z');l(edge,'M15 54L19 55M24 54L27 53');
  s(cloth,'M10 29L13 26L18 25L17 29L14 32L13 35L9 35Z');s(steel,'M26 26L30 25L33 27L35 32L32 35L28 33Z');l(edge,'M28 27L31 27L33 30');
  s(steel,'M10 36L13 36L13 42L11 45L9 44Z M31 36L34 35L34 43L32 47L30 45Z');l(bronze,'M9 42L12 43M31 43L34 42');
  s(ink,'M15 13L16 6L20 3L25 4L29 9L29 16L26 22L23 25L18 22L16 18Z');
  s(steel,'M16 13L18 7L21 5L25 6L27 10V16L25 20L22 23L18 20Z');
  s(shadow,'M23 6L26 8L27 13L24 14L23 20L21 21L19 19L18 15Z');
  l(edge,'M17 12L19 8L22 6M17 15L21 13L27 13');l(gold,'M17 15L21 14L27 14');r(ink,18,16,4,2);r(shine,23,15,2,1);
  s(cloth,'M17 6L17 3L20 1L24 2L26 4L22 4L20 6Z');
  l(ink,'M10 47L4 74',3);l(edge,'M10 49L5 70',1.2);l(gold,'M7 49L13 50',2);
}

export function art(key,className='',variant='') {
  key=aliases[key]??key;
  const isFigure=key==='figure';
  const chosen=key+':'+variant;
  if(!sprites.has(chosen)){
    const img=document.createElement('canvas');
    img.width=isFigure?44:32;img.height=isFigure?92:32;
    const ctx=img.getContext('2d');
    if(isFigure)figure(ctx,variant);
    else if(!renderWeaponIcon(img,variant))object(ctx,key,variant);
    sprites.set(chosen,img);
  }
  const source=sprites.get(chosen),canvas=document.createElement('canvas');
  canvas.width=source.width;canvas.height=source.height;
  canvas.className='exp-art '+className;canvas.setAttribute('aria-hidden','true');
  canvas.getContext('2d').drawImage(source,0,0);
  return canvas;
}
