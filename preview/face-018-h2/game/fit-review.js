// Compare two frames at the same scale and pivot. Keep the pose while swapping clothes.
const CELLS = ['대기', '대기 · 낮게', '슛 준비 · 무릎 굽힘', '슛 준비 · 이마 앞', '점프',
  '릴리즈', '팔로스루', '착지', '가슴 앞 모으기', '슛 올리기', '머리 위 모으기', '착지 회복',
  '걷기 1', '걷기 2', '걷기 3', '걷기 4'];

export function setupFitReview(root) {
  const stage = document.createElement('select'), pose = document.createElement('select');
  const canvas = document.createElement('canvas');
  const grades = document.createElement('div');
  const marks = ['자연스러움', '수정 필요'];
  const buttons = marks.map(label => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = label; grades.append(button);
    return button;
  });
  function labeled(name, control) {
    const label = document.createElement('label');
    label.append(name, control);
    return label;
  }
  function option(value, name) {
    const node = document.createElement('option');
    node.value = value; node.textContent = name;
    return node;
  }
  pose.append(...CELLS.map((name,i) => option(String(i),name)));
  pose.value = '0';
  canvas.width = 400; canvas.height = 246;
  canvas.setAttribute('aria-label','같은 자세와 피부색의 바디 원형과 선택한 의상');
  const captions = document.createElement('div');
  captions.className = 'fitCaptions';
  for (const name of ['바디 원형','선택한 의상']) {
    const label = document.createElement('strong'); label.textContent = name; captions.append(label);
  }
  root.append(labeled('단계별 착용',stage), labeled('비교 자세',pose), captions, canvas, grades);
  let active = null;
  const stateKey = () => 'two-bounce.fit.v1.' + active.spec.id + '.' + active.costume + '.' + pose.value +
    (active.tone === 'gray' ? '' : '.' + active.tone);
  function refresh() {
    if (!active) return;
    const cell = Number(pose.value), spec = active.spec, size = spec.cellSize;
    const sx = cell % spec.columns * size, sy = Math.floor(cell / spec.columns) * size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.imageSmoothingEnabled = false;
    for (const [i,atlas] of [active.bare,active.dressed].entries()) {
      ctx.drawImage(atlas, sx + 34, sy + 7, 200, 246, i*200, 0, 200, 246);
    }
    let rating = '';
    try { rating = localStorage.getItem(stateKey()) || ''; } catch {}
    buttons.forEach((button,i) => button.setAttribute('aria-pressed', String(rating === marks[i])));
  }
  buttons.forEach((button,i) => button.onclick = () => {
    if (!active) return;
    try {
      if (localStorage.getItem(stateKey()) === marks[i]) localStorage.removeItem(stateKey());
      else localStorage.setItem(stateKey(), marks[i]);
    } catch {}
    refresh();
  });
  stage.onchange = () => { if (stage.value && active) active.choose(stage.value); };
  pose.onchange = refresh;
  return {
    hide() { active = null; root.hidden = true; },
    show(spec, costume, bare, dressed, choose, tone) {
      root.setAttribute('aria-label',spec.name+' 의상 피팅');
      const presets = spec.composed.skin.court.presets;
      const list = [['gray','바디 원형'], ...presets.map(([t,b],i) => [
        t+'-'+b, (i+1)+' · '+spec.wardrobe.top[t]+' + '+spec.wardrobe.bottom[b]])];
      stage.replaceChildren(option('','자유 조합'),...list.map(([id,name]) => option(id,name)));
      stage.value = list.some(([id]) => id === costume) ? costume : '';
      active = {spec,costume,bare,dressed,choose,tone};
      root.hidden = false;
      refresh();
    }
  };
}
