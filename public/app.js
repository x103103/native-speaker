const CLIENT_HEADERS = { 'x-improve-text': '1' };
const sections = ['compose', 'loading', 'result', 'error'];
const $ = (id) => document.getElementById(id);

let currentJobId = null;
let currentOptions = [];
let pollGeneration = 0;

function showSection(name) {
  for (const s of sections) $(s).hidden = s !== name;
}

function jobIdFromPath() {
  return location.pathname.match(/^\/j\/([\w-]+)$/)?.[1] ?? null;
}

function showError(message, canRetry) {
  $('error-message').textContent = message;
  $('retry').hidden = !canRetry;
  showSection('error');
}

function renderResult(job) {
  currentOptions = job.options;
  const list = $('options');
  list.replaceChildren(
    ...job.options.map((text, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'option';
      button.innerHTML = '<span class="option-num"></span><span class="option-text"></span>';
      button.querySelector('.option-num').textContent = String(i + 1);
      button.querySelector('.option-text').textContent = text;
      button.addEventListener('click', () => copyOption(i));
      return button;
    }),
  );
  $('original-text').textContent = job.text;
  showSection('result');
}

async function copyOption(index) {
  const text = currentOptions[index];
  if (text === undefined) return;
  await navigator.clipboard.writeText(text);
  document.querySelectorAll('.option').forEach((el, i) => el.classList.toggle('copied', i === index));
  const toast = $('toast');
  toast.textContent = `Copied option ${index + 1}`;
  toast.hidden = false;
  clearTimeout(copyOption.timer);
  copyOption.timer = setTimeout(() => (toast.hidden = true), 1600);
}

async function poll(id) {
  const generation = ++pollGeneration;
  currentJobId = id;
  showSection('loading');
  while (generation === pollGeneration) {
    let res;
    try {
      res = await fetch(`/api/jobs/${id}?wait=1`);
    } catch {
      return showError('Lost connection to the Improve Text server.', true);
    }
    if (!res.ok) return showError(await res.text(), false);
    const job = await res.json();
    if (job.status === 'done') return renderResult(job);
    if (job.status === 'error') return showError(job.message, job.text.trim().length > 0);
  }
}

async function retry() {
  const res = await fetch(`/api/jobs/${currentJobId}/retry`, { method: 'POST', headers: CLIENT_HEADERS });
  if (!res.ok) return showError(await res.text(), false);
  poll(currentJobId);
}

async function submitCompose(event) {
  event.preventDefault();
  const text = $('compose-text').value;
  if (!text.trim()) return;
  const res = await fetch('/api/jobs', {
    method: 'POST',
    headers: { ...CLIENT_HEADERS, 'content-type': 'text/plain; charset=utf-8' },
    body: text,
  });
  if (!res.ok) return showError(await res.text(), false);
  const id = await res.text();
  history.pushState(null, '', `/j/${id}`);
  poll(id);
}

function route() {
  const id = jobIdFromPath();
  if (id) return poll(id);
  pollGeneration++;
  showSection('compose');
  $('compose-text').focus();
}

$('retry').addEventListener('click', retry);
$('compose-form').addEventListener('submit', submitCompose);
$('compose-text').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('compose-form').requestSubmit();
});
document.addEventListener('keydown', (e) => {
  if ($('result').hidden || e.metaKey || e.ctrlKey || e.altKey) return;
  const n = Number(e.key);
  if (n >= 1 && n <= currentOptions.length) copyOption(n - 1);
});
window.addEventListener('popstate', route);

route();
