/* All export assets are served by the card site itself. */
const CardExport = (() => {
  const palette = {
    hands: ['#e2d9ed', '#61467a'], plane: ['#f6d7bd', '#894a2e'],
    planet: ['#e0e5bc', '#526030'], shell: ['#d5e4ec', '#3b6279'],
    sprout: ['#d7e6d3', '#45654f'], sun: ['#f2dea9', '#79582f']
  };
  const images = new Map();
  function image(path) {
    if (!images.has(path)) {
      const img = new Image();
      img.src = path;
      images.set(path, img.decode().then(() => img).catch(error => { images.delete(path); throw error; }));
    }
    return images.get(path);
  }
  function lines(ctx, text, width) {
    const rows = [];
    let row = '';
    for (const word of text.trim().split(/\s+/)) {
      const next = row ? row + ' ' + word : word;
      if (row && ctx.measureText(next).width > width) { rows.push(row); row = ''; }
      if (ctx.measureText(word).width <= width) {
        row = row ? row + ' ' + word : word;
        continue;
      }
      for (const ch of word) {
        if (row && ctx.measureText(row + ch).width > width) { rows.push(row); row = ''; }
        row += ch;
      }
    }
    if (row) rows.push(row);
    return rows;
  }
  function block(ctx,text,x,mid,width,height,size,serif=true) {
    let rows;
    let step;
    do {
      ctx.font = (serif ? '700 ' : '500 ') + size + 'px ' + (serif ? 'VerbMyeongjo, serif' : 'sans-serif');
      step = size * 1.48;
      rows = lines(ctx,text,width);
      if (rows.length*step <= height || size<=18) break;
      size-=2;
    } while (true);
    ctx.textBaseline='middle';
    rows.forEach((row,i)=>ctx.fillText(row,x,mid+(i-(rows.length-1)/2)*step));
    ctx.textBaseline='alphabetic';
  }
  function rule(ctx,x1,x2,y) { ctx.globalAlpha=.35;ctx.fillRect(x1,y,x2-x1,2);ctx.globalAlpha=1; }
  async function drawIllustration(ctx, card, centerX, centerY, maxWidth, maxHeight) {
    const stamp = await image(cardIllustrationPath(card));
    const scale = Math.min(maxWidth / stamp.width, maxHeight / stamp.height);
    const width = Math.round(stamp.width * scale);
    const height = Math.round(stamp.height * scale);
    const tinted = document.createElement('canvas');
    tinted.width = width;
    tinted.height = height;
    const brush = tinted.getContext('2d');
    brush.drawImage(stamp, 0, 0, width, height);
    brush.globalCompositeOperation = 'source-in';
    brush.fillStyle = palette[card.art][1];
    brush.fillRect(0, 0, width, height);
    ctx.drawImage(tinted, Math.round(centerX - width / 2), Math.round(centerY - height / 2));
  }
  async function png(kind,card,settings={}) {
    await document.fonts.load('700 48px VerbMyeongjo');
    const canvas=document.createElement('canvas');
    canvas.width=kind==='question'?1200:756;
    canvas.height=kind==='question'?1200:1056;
    const ctx=canvas.getContext('2d');
    if(kind==='question') {
      ctx.drawImage(await image('assets/question-paper.jpg'),0,0,1200,1200);
      ctx.fillStyle='#685376';ctx.font='600 30px sans-serif';ctx.fillText('Play Your Life Verb',80,110);
      if (card) await drawIllustration(ctx,card,600,268,235,174);
      ctx.fillStyle='#302733';ctx.textAlign='center';
      block(ctx,card?.question || '당신의 삶을 변화시킬 일생동사는 무엇인가?',600,card ? 556 : 486,990,card ? 360 : 510,67);
      if (!card) {
        ctx.fillStyle='#685376';ctx.font='500 34px sans-serif';
        ctx.fillText('日生動詞 : 빛나는 삶을 위한 움직임',600,745);
      }
      ctx.textAlign='left';ctx.fillStyle='#5e5162';ctx.font='700 31px VerbMyeongjo';
      ctx.fillText(card?.verb || '여는 질문',80,1030);
      ctx.font='24px sans-serif';ctx.fillText('질문예술학교 · questionschool.net',80,1090);
    } else if(kind==='back') {
      ctx.fillStyle='#534265';ctx.fillRect(0,0,756,1056);ctx.strokeStyle='#c3aece';ctx.lineWidth=2;ctx.strokeRect(32,32,692,992);
      ctx.textAlign='center';ctx.fillStyle='#eee0f2';ctx.font='135px serif';ctx.fillText('✳',378,480);
      ctx.font='italic 56px Georgia';ctx.fillText('Play Your Life Verb',378,602);ctx.font='24px sans-serif';ctx.fillText('질문예술학교',378,974);
    } else {
      const [paper,ink]=palette[card.art];
      ctx.fillStyle=paper;ctx.fillRect(0,0,756,1056);ctx.fillStyle=ink;
      ctx.font='600 26px monospace';ctx.fillText('NO. '+card.id,55,83);ctx.textAlign='right';ctx.font='27px sans-serif';ctx.fillText(card.group,701,83);
      rule(ctx,55,701,113);
      await drawIllustration(ctx,card,378,345,365,315);
      ctx.textAlign='center';block(ctx,settings.statement?card.practice:card.verb,378,591,654,132,81);
      if(settings.english!==false){ctx.font='italic 43px Georgia';ctx.fillText(card.en,378,709,636);}
      rule(ctx,55,701,756);
      block(ctx,card.question,378,858,625,169,37);
      ctx.font='24px sans-serif';ctx.fillText('Play Your Life Verb',378,991);
    }
    return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('PNG 생성 실패')),'image/png'));
  }
  function download(blob,name) {
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  let loader;
  function loadZip() {
    return loader ||= new Promise((resolve,reject)=>{
      const el=document.createElement('script');el.src='assets/jszip.min.js';
      el.onload=resolve;el.onerror=()=>{loader=null;reject(new Error('ZIP 도구를 불러올 수 없습니다.'));};
      document.head.append(el);
    });
  }
  async function archive(cards,settings,progress) {
    await loadZip();
    const zip=new JSZip();
    for(const [index,card] of cards.entries()){
      progress(index+1,cards.length);
      zip.file('verbs/'+card.id+'.png',await png('verb',card,settings));
    }
    zip.file('opening-question.png',await png('question'));
    zip.file('card-back.png',await png('back'));
    download(await zip.generateAsync({type:'blob'}),'Play-Your-Life-Verb-'+cards.length+'.zip');
  }
  return {png,download,archive};
})();
