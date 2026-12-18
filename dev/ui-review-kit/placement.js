// This is a review overlay. No event writes to the app being reviewed.
const lens = $('#lens'), art = $('#art'), dock = $('#dock'), words = $('#words')
let entry = [], tool = ''
const circ = i => i < 20 ? String.fromCodePoint(9312 + i) : '(' + (i + 1) + ')'

document.addEventListener('click', event => {
  // Chrome requires a user gesture. The viewport overlay also works without fullscreen.
  if (!document.fullscreenElement && !event.target.closest('textarea, select, #copy, #take')) {
    document.documentElement.requestFullscreen?.({navigationUI:'hide'}).catch(() => {})
  }
  const pic = event.target.closest('button.screen')
  if (!pic || !panel.contains(pic)) return
  event.stopPropagation()
  const slide = S[state.pos]
  const label = pic.dataset.view === 'old' ? '変更前' : slide.opts[viewIndex(slide)].label || '変更案'
  state.marks ??= {}
  entry = state.marks[slide.id + '／' + label] ??= []
  $('#art img').src = pic.querySelector('img').src
  lens.hidden = false
  document.body.style.overflow = 'hidden'
  dock.hidden = words.hidden = true
  tool = ''
  draw()
}, true)

function drawPoints(mark) {
  const [a,b] = mark.pts
  let shapes = ''
  if (mark.type === 'mv' && b) {
    const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI
    const distance = Math.hypot(b.x - a.x, b.y - a.y)
    shapes = '<g transform="translate(' + Number(a.x) + ' ' + Number(a.y) + ') rotate(' + angle + ')">' +
      '<path d="M0 0H' + distance + '" stroke="#ffbe54" stroke-width="4"/>' +
      '<path d="M' + (distance-17) + ' 0l-13 -8v16Z" fill="#ffbe54"/></g>'
  }
  const color = mark.type === 'mv' ? '#ffbe54' : '#7cf4d0'
  mark.pts.forEach((pt, i) => {
    const x = Number(pt.x), y = Number(pt.y)
    shapes += '<circle cx="' + x + '" cy="' + y + '" r="16" stroke="#142421" stroke-width="2" fill="' + color + '"/>' +
      '<text x="' + x + '" y="' + (y+6) + '" text-anchor="middle" fill="#102420" font-size="17" font-weight="bold">' + (i+1) + '</text>'
  })
  return shapes
}

function draw() {
  $('#art svg').innerHTML = entry.map(drawPoints).join('')
  const last = entry.at(-1)
  const count = last?.type === tool ? last.pts.length : 0
  let hint = '配置の見本　説明タップで上下切替'
  if (!words.hidden) hint = '入力した内容を優先します'
  else if (tool === 'mv') hint = ['① 動かしたい場所をタップ', '② 移動先をタップ', '① → ②　メモなしなら移動'][count]
  else if (tool === 'pin') hint = '次は ' + circ(count) + '　場所をタップ'
  $('#hint').textContent = hint
  for (const id of ['mv','pin']) {
    $('#'+id).classList.toggle('active', tool === id)
    $('#'+id).setAttribute('aria-pressed', String(tool === id))
  }
  $('#note').textContent = words.hidden ? 'メモ' : '閉じる'
  $('#undo').disabled = $('#note').disabled = !entry.length
  save()
}

$('#hint').onclick = () => dock.classList.toggle('up')
for (const id of ['mv','pin']) {
  $('#'+id).onclick = () => {
    words.hidden = true
    tool = tool === id ? '' : id
    draw()
  }
}
art.onclick = event => {
  if (!words.hidden) {
    words.hidden = true
    draw()
    return
  }
  if (!tool) {
    if (dock.hidden) dock.classList.toggle('up', event.clientY > innerHeight * .45)
    dock.hidden = !dock.hidden
    return
  }
  // Coordinates use the displayed image, excluding the margins on wide or tall phones.
  const rect = art.getBoundingClientRect()
  const x = Math.round((event.clientX - rect.left) * 390 / rect.width)
  const y = Math.round((event.clientY - rect.top) * 820 / rect.height)
  const last = entry.at(-1)
  if (last?.type !== tool || (tool === 'mv' && last.pts.length === 2)) {
    entry.push({type:tool, pts:[], text:''})
  }
  entry.at(-1).pts.push({x,y})
  dock.classList.toggle('up', y > 540)
  draw()
}
$('#undo').onclick = () => {
  words.hidden = true
  const last = entry.at(-1)
  if (!last) return
  last.pts.pop()
  if (!last.pts.length) entry.pop()
  tool = entry.at(-1)?.type || ''
  draw()
}
$('#note').onclick = () => {
  tool = entry.at(-1).type
  words.hidden = !words.hidden
  words.value = entry.at(-1).text
  draw()
  if (!words.hidden) words.focus()
}
words.oninput = () => {
  entry.at(-1).text = words.value
  save()
}
function closeLens() {
  lens.hidden = true
  document.body.style.overflow = ''
  stamp()
}
$('#end').onclick = closeLens
document.addEventListener('keydown', event => {
  if (lens.hidden) return
  if (event.key === 'Escape') closeLens()
  event.stopPropagation()
}, true)

function marked() {
  return Object.entries(state.marks || {}).flatMap(([key, items]) => items.map((m,i) => {
    const move = m.type === 'mv' && m.pts.length === 2
    const pts = m.pts.map((p,j) => circ(j) + '(' + p.x + ',' + p.y + ')').join(move ? ' → ' : '　')
    const instruction = m.text.trim() || (move ? '①のボタンを②へ移動' : '場所のみ・指示保留')
    return '図' + key + '　指示' + (i+1) + '　' + pts + '\n' + instruction
  }))
}
