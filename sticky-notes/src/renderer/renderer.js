const noteId = new URLSearchParams(location.search).get('id');

const COLOR_HEX = {
  yellow: '#fdf6a8',
  green: '#d3f7c4',
  pink: '#ffd6e0',
  purple: '#e4d4ff',
  blue: '#cfecff',
  gray: '#e9e9e9',
  charcoal: '#3a3a3a'
};

const SAFE_TAGS = new Set([
  'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL',
  'BR', 'P', 'DIV', 'UL', 'OL', 'LI', 'SPAN',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6'
]);
const LAYOUT_DECL = /^\s*(margin|padding|text-indent|mso-|tab-stops|list-style|font-family|font-size|color|background|line-height|text-align|white-space)/i;

function normalizeEditorHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const root = doc.body;
  root.querySelectorAll('script, style, meta, link, title, iframe, object, embed, img, svg, math')
    .forEach((el) => el.remove());
  Array.from(root.querySelectorAll('*')).reverse().forEach((el) => {
    if (!SAFE_TAGS.has(el.tagName)) {
      const parent = el.parentNode;
      while (el.firstChild) parent.insertBefore(el.firstChild, el);
      parent.removeChild(el);
      return;
    }
    const style = el.getAttribute('style');
    if (style) {
      const kept = style.split(';').map((d) => d.trim()).filter((d) => d && !LAYOUT_DECL.test(d));
      if (kept.length) el.setAttribute('style', kept.join('; '));
      else el.removeAttribute('style');
    }
    ['class', 'id', 'align', 'dir', 'lang', 'width', 'height', 'border', 'cellpadding', 'cellspacing']
      .forEach((attr) => el.removeAttribute(attr));
  });
  return root.innerHTML;
}

const editor = document.getElementById('editor');
const titlebar = document.getElementById('titlebar');
const addBtn = document.getElementById('addBtn');
const menuBtn = document.getElementById('menuBtn');
const closeBtn = document.getElementById('closeBtn');
const menuPanel = document.getElementById('menuPanel');
const colorRow = document.getElementById('colorRow');
const deleteBtn = document.getElementById('deleteBtn');
const toolbar = document.getElementById('toolbar');

let saveTimer = null;

function applyTheme(color) {
  document.body.className = 'theme-' + color;
  colorRow.querySelectorAll('.swatch').forEach((sw) => {
    sw.classList.toggle('active', sw.title === color);
  });
}

window.notesAPI.onColorChanged(applyTheme);

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    window.notesAPI.save(noteId, { content: editor.innerHTML });
  }, 400);
}

async function init() {
  const note = await window.notesAPI.get(noteId);
  if (note) {
    const content = note.content || '';
    const cleaned = normalizeEditorHtml(content);
    editor.innerHTML = cleaned;
    if (cleaned !== content) window.notesAPI.save(noteId, { content: cleaned });
    applyTheme(note.color || 'yellow');
  }

  const colors = await window.notesAPI.colors();
  colors.forEach((c) => {
    const sw = document.createElement('div');
    sw.className = 'swatch';
    sw.style.background = COLOR_HEX[c] || '#ffffff';
    sw.title = c;
    if (note && note.color === c) sw.classList.add('active');
    sw.addEventListener('click', () => {
      applyTheme(c);
      window.notesAPI.save(noteId, { color: c });
      colorRow.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
      sw.classList.add('active');
    });
    colorRow.appendChild(sw);
  });
}

// Editing
editor.addEventListener('input', scheduleSave);
editor.addEventListener('blur', () => {
  window.notesAPI.save(noteId, { content: editor.innerHTML });
});

editor.addEventListener('paste', (e) => {
  const html = e.clipboardData && e.clipboardData.getData('text/html');
  if (!html) return;
  e.preventDefault();
  document.execCommand('insertHTML', false, normalizeEditorHtml(html));
  scheduleSave();
});

// Toolbar formatting
toolbar.addEventListener('mousedown', (e) => {
  const btn = e.target.closest('.fmt-btn');
  if (!btn) return;
  e.preventDefault();
  document.execCommand(btn.dataset.cmd, false, null);
  editor.focus();
  updateToolbarState();
  scheduleSave();
});

function updateToolbarState() {
  document.querySelectorAll('.fmt-btn').forEach((btn) => {
    const cmd = btn.dataset.cmd;
    let active = false;
    try {
      active = document.queryCommandState(cmd);
    } catch {
      active = false;
    }
    btn.classList.toggle('active', active);
  });
}

document.addEventListener('selectionchange', updateToolbarState);

// Title bar actions
addBtn.addEventListener('click', () => window.notesAPI.create());
document.getElementById('minBtn').addEventListener('click', () => window.winCtl.minimize());
closeBtn.addEventListener('click', () => {
  window.notesAPI.save(noteId, { content: editor.innerHTML });
  window.notesAPI.close(noteId);
});

menuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  menuPanel.hidden = !menuPanel.hidden;
});

document.addEventListener('click', () => {
  menuPanel.hidden = true;
});
menuPanel.addEventListener('click', (e) => e.stopPropagation());

deleteBtn.addEventListener('click', () => {
  window.notesAPI.remove(noteId);
});

init();
