// Importar vários bloqueios de agenda de uma vez (ex.: a programação do clube no mês).
// Uma linha por bloqueio:  DD/MM/AAAA HH:MM-HH:MM | Só presencial | Motivo
// ("Presencial e online" ou nada = fecha tudo). Mostra uma prévia com caixinhas antes de aplicar.
window.NutriDudu = window.NutriDudu || {};

NutriDudu.importarBloqueios = (function () {
  const esc = (t) => NutriDudu.utils.escapeHtml(t ?? '');

  /** Lê o texto colado. Devolve [{ inicio, fim, soPresencial, motivo, linha }] e os erros por linha. */
  function ler(texto) {
    const itens = []; const erros = [];
    String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((linha, i) => {
      const m = linha.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2})(?:[:h](\d{2}))?\s*(?:-|–|a|às|as)\s*(\d{1,2})(?:[:h](\d{2}))?/i);
      if (!m) { erros.push(`Linha ${i + 1}: não entendi a data e o horário ("${linha.slice(0, 40)}").`); return; }
      const [, d, mes, a, h1, m1 = '00', h2, m2 = '00'] = m;
      const iso = `${a}-${mes.padStart(2, '0')}-${d.padStart(2, '0')}`;
      const inicio = new Date(`${iso}T${h1.padStart(2, '0')}:${m1}`);
      const fim = new Date(`${iso}T${h2.padStart(2, '0')}:${m2}`);
      if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || fim <= inicio) { erros.push(`Linha ${i + 1}: horário inválido.`); return; }
      const partes = linha.split('|').map((x) => x.trim());
      const soPresencial = /s[óo]\s*presencial/i.test(linha);
      const motivo = (partes.length >= 3 ? partes[partes.length - 1] : partes[1] && !/presencial|online/i.test(partes[1]) ? partes[1] : '') || 'Compromisso';
      itens.push({ inicio, fim, soPresencial, motivo, linha: i + 1 });
    });
    return { itens, erros };
  }

  async function abrir(profissionais) {
    const { modal, form: f, store, ui, utils, permissoes } = NutriDudu;
    const opcoes = profissionais.filter((p) => p.ativo && permissoes.podeEditarBloqueios(p.id)).map((p) => [p.id, p.nome]);
    if (permissoes.podeEditarBloqueios(null)) opcoes.unshift(['', 'Clínica toda']);
    const [existentes, consultas] = await Promise.all([store.list('bloqueios'), store.list('consultas')]);
    let lidos = [];
    const dlg = modal.formulario({
      titulo: 'Importar bloqueios',
      largo: true,
      textoSalvar: 'Aplicar bloqueios marcados',
      corpo: `
        ${f.selecao('profissionalId', 'Agenda', opcoes, opcoes.find(([id]) => id)?.[0] ?? opcoes[0]?.[0] ?? '')}
        <div class="campo"><label for="ib_texto">Cole a lista (uma linha por bloqueio)</label>
          <textarea id="ib_texto" name="ib_texto" rows="6" placeholder="04/01/2027 14:00-18:00 | Presencial e online | Treino tarde (Rio Branco)"></textarea>
          <p class="campo-ajuda">Formato: <strong>data horário | Só presencial ou Presencial e online | motivo</strong>.</p></div>
        <div data-ib-previa></div>`,
      ler: (form) => ({
        profissionalId: f.valor(form, 'profissionalId') || null,
        marcados: [...form.querySelectorAll('[data-ib-item]:checked')].map((c) => lidos[Number(c.value)]).filter(Boolean),
      }),
      validar: (d) => (d.marcados.length ? {} : { _geral: 'Cole a lista e deixe marcado pelo menos um bloqueio.' }),
      salvar: async (d) => {
        for (const b of d.marcados) {
          await store.create('bloqueios', {
            profissionalId: d.profissionalId, inicio: b.inicio.toISOString(), fim: b.fim.toISOString(),
            diaInteiro: false, motivo: b.motivo, soPresencial: b.soPresencial,
          });
        }
        ui.toast(`${d.marcados.length} bloqueio(s) criado(s).`);
      },
      aoAbrir: (form) => {
        const previa = form.querySelector('[data-ib-previa]');
        const atualizar = () => {
          const prof = form.elements.profissionalId.value || null;
          const { itens, erros } = ler(form.elements.ib_texto.value);
          const agora = new Date();
          lidos = itens.map((b) => {
            const repetido = existentes.some((e) => (e.profissionalId || null) === prof && new Date(e.inicio).getTime() === b.inicio.getTime() && new Date(e.fim).getTime() === b.fim.getTime());
            const conflitos = consultas.filter((c) => ['agendada', 'confirmada'].includes(c.status) && (!prof || c.profissionalId === prof)
              && new Date(c.inicio) < b.fim && new Date(c.fim) > b.inicio
              && !(b.soPresencial && (c.tipo === 'online' || c.modalidade === 'online'))).length;
            return { ...b, repetido, passado: b.fim <= agora, conflitos };
          });
          const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
          previa.innerHTML = (erros.length ? `<p class="alerta alerta-perigo small">${erros.map(esc).join('<br>')}</p>` : '')
            + (lidos.length ? `<p class="small"><strong>${lidos.filter((b) => !b.repetido && !b.passado).length}</strong> de ${lidos.length} para criar. Desmarque o que não quiser.</p>
              <div class="rolagem-x"><table class="tabela-clientes ib-tabela"><thead><tr><th></th><th>Dia</th><th>Horário</th><th>Vale para</th><th>Motivo</th><th></th></tr></thead><tbody>
              ${lidos.map((b, i) => `<tr class="${b.repetido || b.passado ? 'ib-pulado' : ''}"><td><input type="checkbox" data-ib-item value="${i}"${b.repetido || b.passado ? ' disabled' : ' checked'} aria-label="Criar este bloqueio"></td>
                <td>${DIAS[b.inicio.getDay()]} ${esc(utils.data(b.inicio).slice(0, 5))}</td><td>${esc(utils.hora(b.inicio))}–${esc(utils.hora(b.fim))}</td>
                <td>${b.soPresencial ? 'Só presencial' : '<strong>Presencial e online</strong>'}</td><td>${esc(b.motivo)}</td>
                <td class="small">${b.repetido ? 'já existe' : b.passado ? 'já passou' : b.conflitos ? `<span class="texto-perigo">⚠ ${b.conflitos} consulta(s) marcada(s)</span>` : ''}</td></tr>`).join('')}
              </tbody></table></div>` : '');
        };
        form.addEventListener('input', (e) => { if (!e.target.matches('[data-ib-item]')) atualizar(); });
        form.addEventListener('change', (e) => { if (e.target.name === 'profissionalId') atualizar(); });
      },
    });
    return dlg;
  }

  return { abrir, ler };
})();
