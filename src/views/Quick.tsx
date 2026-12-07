/* Saisie rapide : l'utilisateur écrit son programme comme sur un papier, l'app déduit le reste. */
import { MUSCLES } from '../engine/science';
import { parseQuickText } from '../engine/quick';
import { createQuickProgram } from '../state/logic';
import { go, refresh, ui } from '../state/store';
import { fmt } from '../state/format';
import { Icon } from '../ui/Icon';

const EXAMPLE = 'Développé couché 4x8\nTractions\nÉlévations latérales 3x12-15';

export function Quick() {
  const q = ui.quick || (ui.quick = { days: [{ name: 'Séance A', text: '' }] });
  const total = q.days.reduce((n, d) => n + parseQuickText(d.text).length, 0);
  return (
    <div className="quick">
      <button className="link" onClick={() => go('programs')}><Icon name="chevron" size="xs" className="back-chev" /> Programmes</button>
      <h1 style={{ margin: '8px 0 4px' }}>Écris ton programme</h1>
      <p className="muted" style={{ margin: '0 0 4px' }}>Comme sur un papier : <b>une ligne par exercice</b>. Le nom suffit.</p>
      <p className="muted small" style={{ margin: 0 }}>Tu peux ajouter les séries et les reps (« 4x8 », « 3x10-12 »). Sinon l'app les choisit. Muscles, repos, charges et progression : l'app s'occupe de tout.</p>

      {q.days.map((d, i) => {
        const lines = parseQuickText(d.text);
        return (
          <section className="card quick-day" key={i}>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <label className="field day-name grow">
                <input value={d.name} aria-label={`Nom de la séance ${i + 1}`} onChange={(e) => { d.name = e.target.value; refresh(); }} /></label>
              {q.days.length > 1 && <button className="icon-btn danger" aria-label={`Retirer ${d.name}`} onClick={() => { q.days.splice(i, 1); refresh(); }}><Icon name="close" size="sm" /></button>}
            </div>
            <textarea rows={Math.max(4, d.text.split('\n').length + 1)} data-quick={i} aria-label={`Exercices de ${d.name}, un par ligne`}
              placeholder={i === 0 ? EXAMPLE : 'Un exercice par ligne'} value={d.text} autoFocus={i === 0 && !d.text}
              onChange={(e) => { d.text = e.target.value; refresh(); }} />
            {lines.length > 0 && (
              <ul className="quick-preview" aria-label={`Ce que l'app a compris pour ${d.name}`}>
                {lines.map((l, k) => (
                  <li key={k}>
                    <b>{l.name}</b>
                    <span className="muted small"> · {l.sets} × {l.repMin}–{l.repMax}{l.weight ? ` · ${fmt(l.weight)} kg` : ''}
                      {' · '}{l.muscles.length ? l.muscles.slice(0, 2).map((m) => MUSCLES[m]).join(' + ') : <span style={{ color: "var(--warn)" }}>muscles à préciser plus tard</span>}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <button className="link" style={{ marginTop: 12 }} data-a="quick-add-day" onClick={() => { q.days.push({ name: `Séance ${String.fromCharCode(65 + q.days.length)}`, text: '' }); refresh(); }}>+ Ajouter une séance</button>
      <p className="muted small" style={{ margin: '14px 0 0' }}>Les séances tournent dans l'ordre. Pas besoin de connaître tes charges : la première séance te les demande, puis l'app les fait progresser.</p>
      <button className="btn primary big" data-a="quick-create" disabled={!total} onClick={createQuickProgram}>
        {total ? `Créer mon programme (${total} exercice${total > 1 ? 's' : ''})` : 'Créer mon programme'}</button>
    </div>
  );
}
