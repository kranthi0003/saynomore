import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/dm-sans';
import './site.css';

for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  btn.addEventListener('click', async () => {
    const target = document.getElementById(btn.dataset.copy!);
    if (!target) return;
    await navigator.clipboard.writeText(target.textContent ?? '');
    const old = btn.textContent;
    btn.textContent = 'Copied ✓';
    setTimeout(() => (btn.textContent = old), 1500);
  });
}
