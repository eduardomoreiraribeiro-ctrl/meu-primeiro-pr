// Relatórios para o paciente, com a identidade do site (verde-escuro e creme):
// 1) Relatório de exames: resultados + o que cada um fora da referência significa + orientações.
// 2) Relatório de evolução: avaliações, check-ins, objetivos e exames num documento só.
// A IA escreve um rascunho dos textos (sem o nome do paciente); o nutricionista revisa e edita;
// o documento abre numa página própria, pronta para "Salvar como PDF" e mandar no WhatsApp.
window.NutriDudu = window.NutriDudu || {};

NutriDudu.relatorios = (function () {
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const linhas = (t) => esc(t).replace(/\n/g, '<br>');
  const topicos = (t) => {
    const l = String(t || '').split('\n').map((x) => x.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean);
    return l.length > 1 ? `<ul>${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${esc(l[0] || '')}</p>`;
  };
  const num = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return v === null || v === undefined || v === '' || Number.isNaN(n) ? null : n; };
  const fmt = (n, casas = 1) => (n === null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas }));
  const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0] || '';
  const absoluto = (rel) => new URL(rel, location.href).href;
  // A foto vai embutida no relatório (a janela nova e o PDF não dependem de baixar a imagem).
  let fotoEmbutida = null;
  async function carregarFoto() {
    if (fotoEmbutida) return fotoEmbutida;
    try {
      const blob = await (await fetch(absoluto('../nutri/img/perfil.jpg'))).blob();
      fotoEmbutida = await new Promise((ok, falha) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = falha; l.readAsDataURL(blob); });
    } catch (erro) { fotoEmbutida = absoluto('../nutri/img/perfil.jpg'); }
    return fotoEmbutida;
  }

  const SITUACOES = {
    abaixo: ['Abaixo', '#2563eb', '#e8f0ff'], adequado: ['Adequado', '#15803d', '#e6f4ea'],
    acima: ['Acima', '#b91c1c', '#fdecec'], sem_referencia: ['Sem referência', '#5f6f66', '#eef1ef'],
  };

  // ---------------- Documento (página própria, pronta para PDF) ----------------

  const CSS = `
    :root { --fundo:#0e1c18; --fundo2:#173029; --creme:#f4efe6; --creme2:#ece4d6; --texto:#17211b; --suave:#5d6a63; --menta:#b8e0c8; --verde:#2e6b4f; --dourado:#c79a52; }
    * { box-sizing:border-box; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    body { margin:0; background:#d9d4ca; color:var(--texto); font-family:Inter,-apple-system,'Segoe UI',Roboto,sans-serif; line-height:1.55; font-size:14px; }
    .barra { position:sticky; top:0; z-index:5; display:flex; gap:10px; justify-content:center; padding:12px; background:#0e1c18; }
    .barra button { font:inherit; font-weight:600; padding:10px 18px; border-radius:999px; border:0; cursor:pointer; }
    .barra .principal { background:var(--menta); color:var(--fundo); }
    .barra .sec { background:transparent; color:var(--creme); border:1px solid rgba(255,255,255,.3); }
    .barra p { color:var(--creme); margin:0; align-self:center; font-size:12px; opacity:.7; }
    .folha { width:210mm; min-height:297mm; margin:16px auto; background:var(--creme); box-shadow:0 10px 30px rgba(0,0,0,.18); overflow:hidden; }
    .topo { background:var(--fundo); color:var(--creme); padding:26px 34px 24px; display:flex; gap:18px; align-items:center; }
    .topo img { width:64px; height:64px; border-radius:50%; object-fit:cover; border:2px solid var(--menta); }
    .topo small { display:block; letter-spacing:.18em; text-transform:uppercase; font-size:10px; color:var(--menta); font-weight:700; }
    .topo h1 { font-family:Anton,Impact,sans-serif; font-weight:400; text-transform:uppercase; font-size:34px; line-height:1; margin:6px 0 4px; letter-spacing:.01em; }
    .topo .quem { font-size:13px; opacity:.85; }
    .conteudo { padding:24px 34px 30px; }
    h2 { font-family:Anton,Impact,sans-serif; font-weight:400; text-transform:uppercase; font-size:20px; letter-spacing:.02em; margin:22px 0 10px; color:var(--fundo); }
    h2:first-child { margin-top:0; }
    p { margin:0 0 10px; }
    ul { margin:4px 0 10px; padding-left:18px; } li { margin-bottom:4px; }
    .cartoes { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin:6px 0 8px; }
    .cartao { background:#fff; border-radius:14px; padding:12px 14px; border:1px solid #e3dccf; }
    .cartao span { display:block; font-size:11px; color:var(--suave); text-transform:uppercase; letter-spacing:.06em; }
    .cartao strong { display:block; font-size:20px; margin-top:2px; }
    .cartao em { display:block; font-style:normal; font-size:12px; color:var(--suave); }
    .bom { color:#15803d !important; } .ruim { color:#b91c1c !important; }
    table { width:100%; border-collapse:collapse; font-size:12.5px; background:#fff; border-radius:12px; overflow:hidden; }
    th, td { text-align:left; padding:7px 10px; border-bottom:1px solid #eee6d8; vertical-align:top; }
    th { background:var(--creme2); font-size:11px; text-transform:uppercase; letter-spacing:.05em; color:var(--suave); }
    .selo { display:inline-block; padding:2px 9px; border-radius:99px; font-size:11px; font-weight:700; white-space:nowrap; }
    .atencao { background:#fff; border-radius:14px; border:1px solid #e3dccf; border-left:5px solid var(--dourado); padding:12px 16px; margin-bottom:10px; break-inside:avoid; }
    .atencao h3 { margin:0 0 4px; font-size:15px; } .atencao .valor { font-size:12px; color:var(--suave); margin-bottom:6px; }
    .graficos { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
    .grafico { background:#fff; border-radius:14px; border:1px solid #e3dccf; padding:12px 14px; break-inside:avoid; }
    .grafico b { font-size:12px; } .grafico svg { width:100%; height:auto; display:block; margin-top:6px; }
    .meta { display:flex; justify-content:space-between; align-items:center; gap:12px; background:var(--fundo); color:var(--creme); border-radius:14px; padding:14px 18px; margin-bottom:10px; }
    .meta strong { font-family:Anton,Impact,sans-serif; font-weight:400; font-size:30px; color:var(--menta); line-height:1; text-align:center; }
    .meta strong small { display:block; font-family:Inter,sans-serif; font-size:11px; }
    .colunas { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
    .caixa { background:#fff; border-radius:14px; border:1px solid #e3dccf; padding:12px 16px; break-inside:avoid; }
    .aviso { font-size:11px; color:var(--suave); margin-top:16px; }
    .assinatura { margin-top:22px; padding-top:14px; border-top:1px solid #d8cfbf; display:flex; justify-content:space-between; align-items:flex-end; gap:12px; font-size:12px; color:var(--suave); }
    .assinatura b { display:block; color:var(--texto); font-size:14px; }
    @page { size:A4; margin:0; }
    @media print { body { background:#fff; } .barra { display:none; } .folha { margin:0; box-shadow:none; width:auto; min-height:auto; } }
    @media screen and (max-width: 700px) { .folha { width:auto; margin:0; } .cartoes { grid-template-columns:1fr 1fr; } .graficos, .colunas { grid-template-columns:1fr; } }
    @media print { .cartoes { grid-template-columns:repeat(4,1fr); } .graficos, .colunas { grid-template-columns:1fr 1fr; } h2 { break-after:avoid; } }`;

  /** Abre a janela já no toque (o Safari bloqueia janelas abertas depois de esperar). */
  function janelaNova() {
    const j = window.open('', '_blank');
    if (j) j.document.write('<p style="font-family:sans-serif;padding:20px">Preparando o relatório…</p>');
    return j;
  }

  function escrever(janela, titulo, corpo) {
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <title>${esc(titulo)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
      <style>${CSS}</style></head><body>
      <div class="barra"><button class="principal" onclick="window.print()">Salvar como PDF</button><button class="sec" onclick="window.close()">Fechar</button>
        <p>No iPad: Salvar como PDF → ícone de compartilhar → WhatsApp ou Salvar em Arquivos.</p></div>
      <div class="folha">${corpo}</div></body></html>`;
    if (!janela) { NutriDudu.ui.toast('O navegador bloqueou a janela do relatório. Permita pop-ups e tente de novo.', 'erro'); return; }
    janela.document.open(); janela.document.write(html); janela.document.close();
  }

  function topo({ rotulo, titulo, pessoa, data }) {
    return `<div class="topo"><img src="${esc(fotoEmbutida || absoluto('../nutri/img/perfil.jpg'))}" alt="">
      <div><small>${esc(rotulo)}</small><h1>${esc(titulo)}</h1>
      <div class="quem">${esc(pessoa.nome)} · ${esc(data)}</div></div></div>`;
  }

  function assinatura(c) {
    const prof = c.profPorId?.[c.pessoa.profissionalId]?.nome || 'Eduardo Ribeiro';
    return `<div class="assinatura"><div><b>${esc(prof.replace(/^Nutri\s+/i, ''))}</b>Nutricionista</div>
      <div style="text-align:right">WhatsApp (27) 99635-1353<br>nutriduduribeiro.com.br · @nutri.duduribeiro</div></div>`;
  }

  // ---------------- Gráfico simples (SVG) ----------------

  function linha(pontos, { unidade = '', menorMelhor = false } = {}) {
    const p = pontos.filter((x) => x.v !== null);
    if (p.length < 2) return '';
    const L = 300; const A = 120; const m = { e: 34, d: 10, t: 12, b: 22 };
    const vs = p.map((x) => x.v); let min = Math.min(...vs); let max = Math.max(...vs);
    if (min === max) { min -= 1; max += 1; }
    const folga = (max - min) * 0.15; min -= folga; max += folga;
    const x = (i) => m.e + (i * (L - m.e - m.d)) / (p.length - 1);
    const y = (v) => m.t + ((max - v) * (A - m.t - m.b)) / (max - min);
    const caminho = p.map((pt, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(pt.v).toFixed(1)}`).join(' ');
    const melhorou = menorMelhor ? vs[vs.length - 1] < vs[0] : vs[vs.length - 1] > vs[0];
    const cor = menorMelhor === null ? '#2e6b4f' : vs[vs.length - 1] === vs[0] ? '#5d6a63' : melhorou ? '#15803d' : '#b91c1c';
    return `<svg viewBox="0 0 ${L} ${A}" role="img">
      ${[max - folga, min + folga].map((v) => `<text x="${m.e - 6}" y="${y(v) + 4}" font-size="9" text-anchor="end" fill="#8a948e">${fmt(v)}</text><line x1="${m.e}" x2="${L - m.d}" y1="${y(v)}" y2="${y(v)}" stroke="#eee6d8"/>`).join('')}
      <path d="${caminho}" fill="none" stroke="${cor}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${p.map((pt, i) => `<circle cx="${x(i)}" cy="${y(pt.v)}" r="3.5" fill="${cor}"/>`).join('')}
      <text x="${x(0)}" y="${A - 6}" font-size="9" fill="#8a948e">${esc(pt0(p[0].d))}</text>
      <text x="${x(p.length - 1)}" y="${A - 6}" font-size="9" fill="#8a948e" text-anchor="end">${esc(pt0(p[p.length - 1].d))}</text>
      <text x="${x(p.length - 1)}" y="${y(p[p.length - 1].v) - 8}" font-size="10" font-weight="700" fill="${cor}" text-anchor="end">${fmt(p[p.length - 1].v)}${unidade ? ` ${esc(unidade)}` : ''}</text>
    </svg>`;
  }
  const pt0 = (d) => NutriDudu.utils.data(d).slice(0, 5) + '/' + NutriDudu.utils.data(d).slice(8, 10);

  // ---------------- Textos pela IA (ou exemplo, no modo demonstração) ----------------

  async function textosIA(acao, dados, exemplo) {
    const { nuvem } = NutriDudu;
    if (nuvem?.ativa()) return nuvem.textosRelatorio(acao, dados);
    await new Promise((r) => setTimeout(r, 900));
    return exemplo();
  }

  // ================= 1) Relatório de exames =================

  function dadosExame(c, exame) {
    const A = NutriDudu.acompanhamento;
    const plano = A?.atual(c.acompanhamentos || []);
    const itens = exame.analise?.itens || [];
    return {
      paciente: { sexo: c.pessoa.sexo || '', idade: NutriDudu.utils.idade(c.pessoa.dataNascimento) },
      objetivoPrincipal: plano?.objetivoPrincipal || '',
      dataColeta: exame.dataColeta || '',
      foraDaReferencia: itens.filter((i) => ['abaixo', 'acima'].includes(i.situacao)).map(({ nome, valor, unidade, referencia, situacao, nota }) => ({ nome, valor, unidade, referencia, situacao, nota })),
      dentroDaReferencia: itens.filter((i) => i.situacao === 'adequado').map((i) => i.nome),
      pontosDeAtencaoDoNutricionista: exame.analise?.resumo || '',
    };
  }

  function exemploExame(dados) {
    return {
      introducao: 'Este relatório resume os seus exames de sangue. A maior parte dos resultados está dentro do esperado, e alguns pontos merecem atenção na alimentação.',
      itens: dados.foraDaReferencia.map((i) => ({ nome: i.nome, explicacao: `${i.nome} ficou ${i.situacao === 'abaixo' ? 'abaixo' : 'acima'} da referência do laboratório. (Texto de exemplo do modo demonstração.)`, orientacoes: '- Exemplo de orientação prática\n- Outro exemplo de orientação' })),
      orientacoesGerais: 'Vamos acompanhar esses pontos nas próximas consultas e repetir os exames no prazo combinado. (Exemplo do modo demonstração.)',
    };
  }

  function documentoExame(c, exame, t) {
    const { utils } = NutriDudu;
    const itens = exame.analise?.itens || [];
    const fora = itens.filter((i) => ['abaixo', 'acima'].includes(i.situacao));
    const selo = (s) => { const [r, cor, fundo] = SITUACOES[s] || SITUACOES.sem_referencia; return `<span class="selo" style="color:${cor};background:${fundo}">${r}</span>`; };
    const ordem = [...itens].sort((a, b) => (['abaixo', 'acima'].includes(b.situacao) ? 1 : 0) - (['abaixo', 'acima'].includes(a.situacao) ? 1 : 0));
    return `${topo({ rotulo: 'Relatório de exames', titulo: 'Seus exames', pessoa: c.pessoa, data: `coleta de ${utils.data(exame.dataColeta)}${exame.laboratorio ? ` · ${exame.laboratorio}` : ''}` })}
      <div class="conteudo">
        <p>${linhas(t.introducao)}</p>
        <div class="cartoes" style="grid-template-columns:repeat(3,1fr)">
          <div class="cartao"><span>Exames avaliados</span><strong>${itens.length}</strong></div>
          <div class="cartao"><span>Dentro da referência</span><strong class="bom">${itens.filter((i) => i.situacao === 'adequado').length}</strong></div>
          <div class="cartao"><span>Merecem atenção</span><strong class="${fora.length ? 'ruim' : 'bom'}">${fora.length}</strong></div>
        </div>
        ${t.itens.length ? `<h2>O que merece atenção</h2>${t.itens.map((x) => {
          const i = fora.find((f) => f.nome === x.nome) || {};
          return `<div class="atencao"><h3>${esc(x.nome)} ${i.situacao ? selo(i.situacao) : ''}</h3>
            ${i.valor ? `<div class="valor">Seu resultado: <b>${esc(i.valor)} ${esc(i.unidade || '')}</b>${i.referencia ? ` · referência: ${esc(i.referencia)}` : ''}</div>` : ''}
            <p>${linhas(x.explicacao)}</p>${x.orientacoes ? `<b>Na alimentação:</b>${topicos(x.orientacoes)}` : ''}</div>`;
        }).join('')}` : ''}
        <h2>Todos os resultados</h2>
        <table><thead><tr><th>Exame</th><th>Resultado</th><th>Referência</th><th>Situação</th></tr></thead>
          <tbody>${ordem.map((i) => `<tr><td><b>${esc(i.nome)}</b></td><td>${esc(i.valor)} ${esc(i.unidade)}</td><td>${esc(i.referencia) || '—'}</td><td>${selo(i.situacao)}</td></tr>`).join('')}</tbody></table>
        ${t.orientacoesGerais ? `<h2>Próximos passos</h2><p>${linhas(t.orientacoesGerais)}</p>` : ''}
        <p class="aviso">As referências são as do laboratório. Este relatório tem caráter de orientação nutricional e não substitui a avaliação médica.</p>
        ${assinatura(c)}
      </div>`;
  }

  async function exame(c, ex, botao) {
    const { ui, modal, store } = NutriDudu;
    if (!ex.analise?.itens?.length) { ui.toast('Analise e salve os resultados do exame antes.', 'erro'); return; }
    let textos = ex.relatorioPaciente;
    if (!textos) {
      if (botao) { botao.disabled = true; botao.textContent = '⏳ Escrevendo…'; }
      ui.toast('A IA está escrevendo o rascunho do relatório…');
      try {
        const dados = dadosExame(c, ex);
        textos = await textosIA('relatorio-exame', dados, () => exemploExame(dados));
      } catch (erro) { ui.toast(erro.message, 'erro'); return; } finally { if (botao) { botao.disabled = false; botao.textContent = '📄 Relatório para o paciente'; } }
    }
    const area = (nome, rotulo, valor, linhasN = 3) => `<div class="campo"><label for="${nome}">${esc(rotulo)}</label><textarea id="${nome}" name="${nome}" rows="${linhasN}">${esc(valor)}</textarea></div>`;
    const dlg = modal.formulario({
      titulo: `Relatório de exames · ${primeiroNome(c.pessoa.nome)}`,
      largo: true,
      textoSalvar: 'Gerar relatório',
      corpo: `<p class="alerta alerta-aviso">Rascunho escrito pela IA. Revise e ajuste do seu jeito antes de gerar.</p>
        ${area('r_intro', 'Introdução', textos.introducao, 3)}
        ${textos.itens.map((x, i) => `<fieldset class="rel-item"><legend>${esc(x.nome)}</legend><input type="hidden" name="r_nome_${i}" value="${esc(x.nome)}">
          ${area(`r_exp_${i}`, 'O que significa', x.explicacao, 3)}${area(`r_ori_${i}`, 'Orientações de alimentação (um tópico por linha)', x.orientacoes, 4)}</fieldset>`).join('')}
        ${area('r_fim', 'Próximos passos', textos.orientacoesGerais, 3)}`,
      ler: (form) => ({
        introducao: form.r_intro.value.trim(),
        itens: textos.itens.map((x, i) => ({ nome: form[`r_nome_${i}`].value, explicacao: form[`r_exp_${i}`].value.trim(), orientacoes: form[`r_ori_${i}`].value.trim() })),
        orientacoesGerais: form.r_fim.value.trim(),
      }),
      salvar: async (t) => {
        const j = janelaNova();
        await carregarFoto();
        escrever(j, `Exames de ${c.pessoa.nome}`, documentoExame(c, ex, t));
        await store.update('exames', ex.id, { relatorioPaciente: t });
      },
    });
    dlg.querySelector('.modal-rodape')?.insertAdjacentHTML('afterbegin', '<button type="button" class="btn btn-texto" data-rel-refazer style="margin-right:auto">Reescrever com IA</button>');
    dlg.querySelector('[data-rel-refazer]')?.addEventListener('click', async () => {
      dlg.close();
      await store.update('exames', ex.id, { relatorioPaciente: null });
      exame(c, { ...ex, relatorioPaciente: null });
    });
  }

  // ================= 3) Relatório de evolução =================

  function dadosEvolucao(c) {
    const { utils, areaPaciente, acompanhamento: A } = NutriDudu;
    const d = areaPaciente.montar({
      pessoa: c.pessoa, profissional: null, consultas: c.consultas, pacotes: c.pacotes, servicos: Object.values(c.servicoPorId || {}),
      avaliacoes: c.avaliacoes, checkins: c.checkins || [], objetivos: A ? A.publico(A.atual(c.acompanhamentos || [])) : null, agora: new Date(),
    });
    const ev = d.evolucao || [];
    const prim = ev[0]; const ult = ev[ev.length - 1];
    const dif = (k) => (prim && ult && prim[k] !== null && ult[k] !== null && ev.length > 1 ? Math.round((ult[k] - prim[k]) * 10) / 10 : null);
    const scores = (d.checkins || []).map((x) => x.score).filter((x) => x !== null);
    const metade = Math.max(1, Math.floor(scores.length / 2));
    const media = (l) => (l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null);
    const exames = [...(c.exames || [])].filter((e) => e.analise?.itens?.length).sort((a, b) => String(a.dataColeta).localeCompare(String(b.dataColeta)));
    const chave = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    let mudancasExames = [];
    if (exames.length >= 2) {
      const [antes, depois] = exames.slice(-2);
      mudancasExames = depois.analise.itens.map((i) => {
        const a = antes.analise.itens.find((x) => chave(x.nome) === chave(i.nome));
        return a && a.situacao !== i.situacao ? { nome: i.nome, antes: `${a.valor} ${a.unidade || ''}`.trim(), depois: `${i.valor} ${i.unidade || ''}`.trim(), situacaoAntes: a.situacao, situacaoAgora: i.situacao } : null;
      }).filter(Boolean);
    }
    const primeira = (c.consultas || []).filter((x) => x.status === 'realizada').sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
    return {
      tela: { d, ev, prim, ult, scores, exames, mudancasExames },
      ia: {
        paciente: { sexo: c.pessoa.sexo || '', idade: utils.idade(c.pessoa.dataNascimento) },
        acompanhamentoDesde: primeira ? utils.isoDia(primeira.inicio) : '',
        consultasRealizadas: (d.consultas || []).length,
        objetivos: d.objetivos || null,
        avaliacoes: { quantidade: ev.length, primeira: prim || null, ultima: ult || null, variacao: { pesoKg: dif('peso'), gorduraPercentual: dif('gordura'), massaMagraKg: dif('massaMagra'), cinturaCm: dif('cintura') } },
        checkins: { respondidos: scores.length, mediaInicio: media(scores.slice(0, metade)), mediaRecente: media(scores.slice(-metade)), escala: '0 a 100' },
        exames: { laudos: exames.length, mudancasEntreOsDoisUltimos: mudancasExames },
      },
    };
  }

  function exemploEvolucao() {
    return {
      resumo: 'Desde o início do acompanhamento, você evoluiu de forma consistente. (Texto de exemplo do modo demonstração.)',
      conquistas: ['Exemplo de conquista 1', 'Exemplo de conquista 2', 'Exemplo de conquista 3'],
      proximosPassos: ['Exemplo de próximo passo 1', 'Exemplo de próximo passo 2'],
    };
  }

  function documentoEvolucao(c, base, t) {
    const { utils } = NutriDudu;
    const { d, ev, prim, ult, scores } = base.tela;
    const ia = base.ia;
    const variacao = (k, unidade, menorMelhor) => {
      const v = ia.avaliacoes.variacao[k];
      if (v === null) return '';
      const bom = menorMelhor ? v < 0 : v > 0;
      return `<em class="${v === 0 || menorMelhor === null ? '' : bom ? 'bom' : 'ruim'}">${v > 0 ? '+' : ''}${fmt(v)} ${unidade} desde o início</em>`;
    };
    const cartao = (rotulo, valor, unidade, k, menorMelhor) => (valor === null || valor === undefined ? '' : `<div class="cartao"><span>${rotulo}</span><strong>${fmt(valor)} ${unidade}</strong>${variacao(k, unidade, menorMelhor)}</div>`);
    const graf = (titulo, k, unidade, menorMelhor) => { const g = linha(ev.map((x) => ({ d: x.data, v: x[k] })), { unidade, menorMelhor }); return g ? `<div class="grafico"><b>${titulo}</b>${g}</div>` : ''; };
    const o = d.objetivos;
    const desde = ia.acompanhamentoDesde ? utils.data(ia.acompanhamentoDesde) : '';
    const graficoCheckin = scores.length >= 2 ? `<div class="grafico"><b>Nota dos check-ins (0 a 100)</b>${linha((d.checkins || []).filter((x) => x.score !== null).map((x) => ({ d: x.data, v: x.score })), {})}</div>` : '';
    const SIT = { abaixo: 'abaixo', adequado: 'adequado', acima: 'acima', sem_referencia: 'sem referência' };
    return `${topo({ rotulo: 'Relatório de evolução', titulo: 'Sua evolução', pessoa: c.pessoa, data: `${desde ? `desde ${desde} · ` : ''}${ia.consultasRealizadas} consulta(s) · ${utils.data(new Date())}` })}
      <div class="conteudo">
        <p>${linhas(t.resumo)}</p>
        ${ult ? `<div class="cartoes">${cartao('Peso', ult.peso, 'kg', 'pesoKg', null)}${cartao('% de gordura', ult.gordura, '%', 'gorduraPercentual', true)}${cartao('Massa magra', ult.massaMagra, 'kg', 'massaMagraKg', false)}${cartao('Cintura', ult.cintura, 'cm', 'cinturaCm', true)}</div>` : ''}
        ${ev.length >= 2 || graficoCheckin ? `<h2>Gráficos</h2><div class="graficos">${graf('Peso (kg)', 'peso', 'kg', null)}${graf('% de gordura', 'gordura', '%', true)}${graf('Massa magra (kg)', 'massaMagra', 'kg', false)}${graf('Cintura (cm)', 'cintura', 'cm', true)}${graficoCheckin}</div>` : ''}
        ${o ? `<h2>Seus objetivos</h2>
          ${o.meta ? `<div class="meta"><div><small style="opacity:.7">META</small><br><b style="font-size:16px">${esc(o.meta.titulo || 'Sua meta')}</b>${o.meta.data ? `<br><span style="opacity:.8">${esc(utils.data(o.meta.data))}</span>` : ''}</div>${o.meta.dias !== null && o.meta.dias >= 0 ? `<strong>${o.meta.dias}<small>dias</small></strong>` : ''}</div>` : ''}
          <div class="caixa">${[['Principal', o.objetivoPrincipal], ['Próximos 3 meses', o.objetivoCurto], ['6 a 12 meses', o.objetivoMedio], ['Longo prazo', o.objetivoLongo]].filter(([, v]) => v).map(([r, v]) => `<p><b>${r}:</b> ${esc(v)}</p>`).join('')}</div>` : ''}
        ${base.tela.mudancasExames.length ? `<h2>Exames: o que mudou</h2><table><thead><tr><th>Exame</th><th>Antes</th><th>Agora</th></tr></thead><tbody>${base.tela.mudancasExames.map((m) => `<tr><td><b>${esc(m.nome)}</b></td><td>${esc(m.antes)} (${SIT[m.situacaoAntes] || ''})</td><td>${esc(m.depois)} (${SIT[m.situacaoAgora] || ''})</td></tr>`).join('')}</tbody></table>` : ''}
        <div class="colunas" style="margin-top:18px">
          <div class="caixa"><h2 style="margin-top:0">Conquistas</h2>${t.conquistas.length ? `<ul>${t.conquistas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>
          <div class="caixa"><h2 style="margin-top:0">Próximos passos</h2>${t.proximosPassos.length ? `<ul>${t.proximosPassos.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>
        </div>
        ${prim && ult && ev.length > 1 ? `<p class="aviso">Comparação entre a primeira avaliação (${esc(utils.data(prim.data))}) e a mais recente (${esc(utils.data(ult.data))}).</p>` : ''}
        ${assinatura(c)}
      </div>`;
  }

  async function evolucao(c, botao) {
    const { ui, modal, store, permissoes } = NutriDudu;
    const base = dadosEvolucao(c);
    if (!base.tela.ev.length && !base.tela.scores.length && !base.ia.objetivos) { ui.toast('Ainda não há avaliações, check-ins ou objetivos para montar o relatório.', 'erro'); return; }
    if (botao) { botao.disabled = true; botao.textContent = '⏳ Escrevendo…'; }
    ui.toast('A IA está escrevendo o rascunho do relatório…');
    let textos;
    try {
      textos = await textosIA('relatorio-evolucao', base.ia, exemploEvolucao);
    } catch (erro) { ui.toast(erro.message, 'erro'); return; } finally { if (botao) { botao.disabled = false; botao.textContent = '📄 Relatório de evolução'; } }
    const area = (nome, rotulo, valor, n = 4) => `<div class="campo"><label for="${nome}">${esc(rotulo)}</label><textarea id="${nome}" name="${nome}" rows="${n}">${esc(valor)}</textarea></div>`;
    modal.formulario({
      titulo: `Relatório de evolução · ${primeiroNome(c.pessoa.nome)}`,
      largo: true,
      textoSalvar: 'Gerar relatório',
      corpo: `<p class="alerta alerta-aviso">Rascunho escrito pela IA a partir dos números do sistema. Revise antes de gerar. Os gráficos e números entram sozinhos.</p>
        ${area('r_resumo', 'Resumo da evolução', textos.resumo, 5)}
        ${area('r_conq', 'Conquistas (uma por linha)', textos.conquistas.join('\n'), 5)}
        ${area('r_prox', 'Próximos passos (um por linha)', textos.proximosPassos.join('\n'), 4)}`,
      ler: (form) => ({
        resumo: form.r_resumo.value.trim(),
        conquistas: form.r_conq.value.split('\n').map((x) => x.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean),
        proximosPassos: form.r_prox.value.split('\n').map((x) => x.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean),
      }),
      salvar: async (t) => {
        const j = janelaNova();
        await carregarFoto();
        escrever(j, `Evolução de ${c.pessoa.nome}`, documentoEvolucao(c, base, t));
        await store.create('interacoes', { pessoaId: c.pessoa.id, dataHora: new Date().toISOString(), tipo: 'nota', autor: permissoes.atual(), automatico: true, descricao: 'Relatório de evolução gerado.' });
      },
    });
  }

  return { exame, evolucao, documentoExame, documentoEvolucao, dadosEvolucao };
})();
