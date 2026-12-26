import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/dm-sans';
import './site.css';

const plan = document.querySelector<HTMLFormElement>('.sample-plan')!;
const total = plan.querySelector('output')!;
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
function updateSavings() {
  const selected = plan.querySelectorAll<HTMLInputElement>('input:checked');
  const monthly = Array.from(selected).reduce((sum, input) => sum + Number(input.value), 0);
  total.value = `${rupees.format(monthly * 12)} / year`;
}
plan.addEventListener('change', () => {
  updateSavings();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    total.animate([{ transform: 'translateY(4px)', opacity: 0.55 }, { transform: 'none', opacity: 1 }], { duration: 250 });
  }
});
window.addEventListener('pageshow', updateSavings);

const choices = document.querySelectorAll<HTMLButtonElement>('.ai-choices button');
for (const choice of choices) {
  choice.addEventListener('click', () => {
    for (const button of choices) {
      const active = button === choice;
      button.setAttribute('aria-pressed', String(active));
      document.getElementById(button.getAttribute('aria-controls')!)!.hidden = !active;
    }
  });
}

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
